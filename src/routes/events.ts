// Events & Bookings Routes - ArtistHub
import { Hono } from 'hono'
import { Bindings } from '../types'
import { verifyJWT, getAuthToken } from '../utils/auth'

const events = new Hono<{ Bindings: Bindings }>()

async function getCurrentUser(c: any) {
  const token = getAuthToken(c.req.header('Authorization'))
  if (!token) return null
  return verifyJWT(token, c.env.JWT_SECRET || 'ah_secret_2024')
}

// POST /api/events - Create event
events.post('/', async (c) => {
  try {
    const user = await getCurrentUser(c)
    if (!user || (user.role !== 'organizer' && user.role !== 'super_admin')) return c.json({ error: 'Organizer access required' }, 403)

    const body = await c.req.json()
    const { title, description, event_type, event_date, event_time, duration_hours, venue, city, state, budget_min, budget_max, audience_size, requirements } = body

    if (!title || !event_type || !event_date || !budget_min || !budget_max) {
      return c.json({ error: 'Title, event type, date and budget are required' }, 400)
    }

    const result = await c.env.DB.prepare(`
      INSERT INTO events (organizer_id, title, description, event_type, event_date, event_time, duration_hours, venue, city, state, budget_min, budget_max, audience_size, requirements)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      user.userId, title, description || null, event_type, event_date,
      event_time || null, duration_hours || 2, venue || null, city || null, state || null,
      budget_min, budget_max, audience_size || null, requirements || null
    ).run()

    const eventId = result.meta.last_row_id

    // Find matching artists and suggest them
    const { results: matchingArtists } = await c.env.DB.prepare(`
      SELECT ap.id, u.name, ap.stage_name, ap.category, ap.rating
      FROM artist_profiles ap
      JOIN users u ON ap.user_id = u.id
      LEFT JOIN artist_rates ar ON ar.artist_id = ap.id AND ar.event_type = ?
      LEFT JOIN artist_availability aa ON aa.artist_id = ap.id AND aa.date = ?
      WHERE ap.approval_status = 'approved'
        AND (aa.status = 'available' OR aa.status IS NULL)
        AND (ar.min_rate <= ? OR ar.min_rate IS NULL)
      ORDER BY ap.rating DESC
      LIMIT 10
    `).bind(event_type, event_date, budget_max).all()

    return c.json({
      success: true,
      event_id: eventId,
      message: 'Event created successfully!',
      suggested_artists: matchingArtists
    })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// GET /api/events - Get organizer's events
events.get('/', async (c) => {
  try {
    const user = await getCurrentUser(c)
    if (!user) return c.json({ error: 'Authentication required' }, 401)

    let query = `
      SELECT e.*, u.name as organizer_name
      FROM events e
      JOIN users u ON e.organizer_id = u.id
    `
    
    if (user.role === 'organizer') {
      query += ` WHERE e.organizer_id = ${user.userId}`
    }
    
    query += ' ORDER BY e.created_at DESC'

    const { results } = await c.env.DB.prepare(query).all()
    return c.json({ success: true, events: results })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// GET /api/events/:id - Get event details
events.get('/:id', async (c) => {
  try {
    const user = await getCurrentUser(c)
    if (!user) return c.json({ error: 'Authentication required' }, 401)

    const event = await c.env.DB.prepare(`
      SELECT e.*, u.name as organizer_name, u.phone as organizer_phone
      FROM events e JOIN users u ON e.organizer_id = u.id
      WHERE e.id = ?
    `).bind(c.req.param('id')).first<any>()

    if (!event) return c.json({ error: 'Event not found' }, 404)

    // Get booking requests for this event
    const { results: bookings } = await c.env.DB.prepare(`
      SELECT br.*, ap.stage_name, u.name as artist_name, u.avatar_url, ap.category, ap.rating
      FROM booking_requests br
      JOIN artist_profiles ap ON br.artist_id = ap.id
      JOIN users u ON ap.user_id = u.id
      WHERE br.event_id = ?
      ORDER BY br.created_at DESC
    `).bind(event.id).all()

    return c.json({ success: true, event: { ...event, bookings } })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// POST /api/events/:id/request - Send booking request to artist
events.post('/:id/request', async (c) => {
  try {
    const user = await getCurrentUser(c)
    if (!user || (user.role !== 'organizer' && user.role !== 'super_admin')) return c.json({ error: 'Organizer access required' }, 403)

    const eventId = c.req.param('id')
    const { artist_id, offered_amount, message } = await c.req.json()

    const event = await c.env.DB.prepare('SELECT * FROM events WHERE id = ? AND organizer_id = ?').bind(eventId, user.userId).first<any>()
    if (!event) return c.json({ error: 'Event not found' }, 404)

    // Check if request already sent
    const existing = await c.env.DB.prepare(
      'SELECT id FROM booking_requests WHERE event_id = ? AND artist_id = ?'
    ).bind(eventId, artist_id).first()
    
    if (existing) return c.json({ error: 'Request already sent to this artist' }, 409)

    const result = await c.env.DB.prepare(`
      INSERT INTO booking_requests (event_id, organizer_id, artist_id, offered_amount, message)
      VALUES (?, ?, ?, ?, ?)
    `).bind(eventId, user.userId, artist_id, offered_amount, message).run()

    // Get artist user_id for notification
    const artistProfile = await c.env.DB.prepare(
      'SELECT user_id FROM artist_profiles WHERE id = ?'
    ).bind(artist_id).first<any>()

    if (artistProfile) {
      await c.env.DB.prepare(`
        INSERT INTO notifications (user_id, title, message, type, link)
        VALUES (?, ?, ?, ?, ?)
      `).bind(
        artistProfile.user_id,
        '🎬 New Booking Request!',
        `You have a new booking request for "${event.title}" on ${event.event_date}. Offered amount: ₹${offered_amount.toLocaleString()}`,
        'info',
        `/artist/bookings`
      ).run()
    }

    // Update event status
    await c.env.DB.prepare(
      "UPDATE events SET status = 'artists_requested', updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(eventId).run()

    return c.json({ success: true, booking_id: result.meta.last_row_id, message: 'Request sent successfully!' })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// POST /api/events/:id/confirm/:booking_id - Confirm artist
events.post('/:id/confirm/:booking_id', async (c) => {
  try {
    const user = await getCurrentUser(c)
    if (!user || (user.role !== 'organizer' && user.role !== 'super_admin')) return c.json({ error: 'Organizer access required' }, 403)

    const { id: eventId, booking_id } = c.req.param()

    const booking = await c.env.DB.prepare(`
      SELECT br.*, e.title as event_title, e.event_date
      FROM booking_requests br
      JOIN events e ON br.event_id = e.id
      WHERE br.id = ? AND br.event_id = ? AND br.organizer_id = ? AND br.status = 'accepted'
    `).bind(booking_id, eventId, user.userId).first<any>()

    if (!booking) return c.json({ error: 'Booking not found or not accepted by artist' }, 404)

    // Create payment record
    const total = booking.offered_amount
    const platformFee = Math.round(total * 0.1) // 10%
    const artistAmount = total - platformFee // 90%

    await c.env.DB.prepare(`
      INSERT INTO payments (booking_id, event_id, organizer_id, artist_id, total_amount, platform_fee, artist_amount)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).bind(booking.id, eventId, user.userId, booking.artist_id, total, platformFee, artistAmount).run()

    await c.env.DB.prepare(`
      UPDATE booking_requests SET status = 'confirmed', confirmed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(booking_id).run()

    await c.env.DB.prepare(`
      UPDATE events SET status = 'confirmed', updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).bind(eventId).run()

    // Notify artist
    const artistProfile = await c.env.DB.prepare('SELECT user_id FROM artist_profiles WHERE id = ?').bind(booking.artist_id).first<any>()
    if (artistProfile) {
      await c.env.DB.prepare(`
        INSERT INTO notifications (user_id, title, message, type, link)
        VALUES (?, ?, ?, ?, ?)
      `).bind(
        artistProfile.user_id,
        '✅ Booking Confirmed!',
        `Your booking for "${booking.event_title}" on ${booking.event_date} has been confirmed! Please proceed with the payment.`,
        'success',
        '/artist/bookings'
      ).run()
    }

    return c.json({
      success: true,
      message: 'Artist confirmed! Please complete payment.',
      payment_info: { total, platform_fee: platformFee, artist_amount: artistAmount }
    })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// GET /api/events/suggestions/artists - Get suggested artists for event params
events.get('/suggestions/artists', async (c) => {
  try {
    const { event_type, date, budget_max, city } = c.req.query()

    let query = `
      SELECT ap.id, ap.stage_name, ap.category, ap.city, ap.rating, ap.total_bookings,
             u.name, u.avatar_url,
             ar.min_rate, ar.max_rate, ar.event_type as rate_event_type
      FROM artist_profiles ap
      JOIN users u ON ap.user_id = u.id
      LEFT JOIN artist_rates ar ON ar.artist_id = ap.id AND ar.event_type = ?
      WHERE ap.approval_status = 'approved'
    `
    const params: any[] = [event_type || 'corporate']

    if (date) {
      query += ` AND ap.id NOT IN (
        SELECT artist_id FROM artist_availability WHERE date = ? AND status = 'booked'
      )`
      params.push(date)
    }

    if (budget_max) {
      query += ' AND (ar.min_rate <= ? OR ar.min_rate IS NULL)'
      params.push(parseInt(budget_max))
    }

    if (city) {
      query += ' AND (ap.city LIKE ? OR ap.state LIKE ?)'
      params.push(`%${city}%`, `%${city}%`)
    }

    query += ' ORDER BY ap.is_featured DESC, ap.rating DESC LIMIT 20'

    const { results } = await c.env.DB.prepare(query).bind(...params).all()
    return c.json({ success: true, artists: results })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

export default events

// Artist Routes - ArtistHub
import { Hono } from 'hono'
import { Bindings } from '../types'
import { verifyJWT, getAuthToken } from '../utils/auth'

const artists = new Hono<{ Bindings: Bindings }>()

// Middleware to get current user
async function getCurrentUser(c: any) {
  const token = getAuthToken(c.req.header('Authorization'))
  if (!token) return null
  return verifyJWT(token, c.env.JWT_SECRET || 'ah_secret_2024')
}

// GET /api/artists - List all approved artists (public)
artists.get('/', async (c) => {
  try {
    const { category, city, event_type, date, budget_max, search } = c.req.query()
    
    let query = `
      SELECT ap.*, u.name, u.email, u.phone, u.avatar_url,
        GROUP_CONCAT(DISTINCT ar.event_type || ':' || ar.min_rate || '-' || ar.max_rate) as rates
      FROM artist_profiles ap
      JOIN users u ON ap.user_id = u.id
      LEFT JOIN artist_rates ar ON ar.artist_id = ap.id
      WHERE ap.approval_status = 'approved' AND u.is_active = 1
    `
    const params: any[] = []
    
    if (category) { query += ' AND ap.category = ?'; params.push(category) }
    if (city) { query += ' AND (ap.city LIKE ? OR ap.state LIKE ?)'; params.push(`%${city}%`, `%${city}%`) }
    if (search) { query += ' AND (u.name LIKE ? OR ap.stage_name LIKE ? OR ap.bio LIKE ?)'; params.push(`%${search}%`, `%${search}%`, `%${search}%`) }
    
    // Filter by availability date
    if (date) {
      query += ` AND ap.id NOT IN (
        SELECT artist_id FROM artist_availability WHERE date = ? AND status = 'booked'
      )`
      params.push(date)
    }
    
    // Filter by budget
    if (budget_max && event_type) {
      query += ` AND ap.id IN (
        SELECT artist_id FROM artist_rates WHERE event_type = ? AND min_rate <= ?
      )`
      params.push(event_type, parseInt(budget_max))
    }
    
    query += ' GROUP BY ap.id ORDER BY ap.is_featured DESC, ap.rating DESC, ap.total_bookings DESC'

    const stmt = c.env.DB.prepare(query)
    const { results } = await stmt.bind(...params).all()
    
    return c.json({ success: true, artists: results })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// GET /api/artists/rates - Get my own rates (MUST be before /:id to avoid wildcard capture)
artists.get('/rates', async (c) => {
  try {
    const user = await getCurrentUser(c)
    if (!user || user.role !== 'artist') return c.json({ error: 'Artist access required' }, 403)

    const profile = await c.env.DB.prepare('SELECT id FROM artist_profiles WHERE user_id = ?').bind(user.userId).first<any>()
    if (!profile) return c.json({ error: 'Profile not found' }, 404)

    const { results } = await c.env.DB.prepare(
      'SELECT * FROM artist_rates WHERE artist_id = ? ORDER BY event_type ASC'
    ).bind(profile.id).all()

    return c.json({ success: true, rates: results })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// GET /api/artists/:id - Get artist profile (public)
artists.get('/:id', async (c) => {
  try {
    const id = c.req.param('id')
    
    const profile = await c.env.DB.prepare(`
      SELECT ap.*, u.name, u.email, u.phone, u.avatar_url
      FROM artist_profiles ap
      JOIN users u ON ap.user_id = u.id
      WHERE ap.id = ? AND ap.approval_status = 'approved'
    `).bind(id).first<any>()

    if (!profile) return c.json({ error: 'Artist not found' }, 404)

    const [rates, works, availability] = await Promise.all([
      c.env.DB.prepare('SELECT * FROM artist_rates WHERE artist_id = ?').bind(id).all(),
      c.env.DB.prepare('SELECT * FROM artist_works WHERE artist_id = ? ORDER BY year DESC').bind(id).all(),
      c.env.DB.prepare('SELECT * FROM artist_availability WHERE artist_id = ? AND date >= date("now") ORDER BY date ASC LIMIT 90').bind(id).all()
    ])

    return c.json({
      success: true,
      artist: {
        ...profile,
        rates: rates.results,
        works: works.results,
        availability: availability.results
      }
    })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// Shared handler: Update own profile (artist only)
async function handleUpdateProfile(c: any) {
  try {
    const user = await getCurrentUser(c)
    if (!user || user.role !== 'artist') return c.json({ error: 'Artist access required' }, 403)

    // Fetch existing profile first so we can preserve NOT NULL fields if not provided
    const existing = await c.env.DB.prepare(`
      SELECT ap.*, u.name FROM artist_profiles ap
      JOIN users u ON ap.user_id = u.id
      WHERE ap.user_id = ?
    `).bind(user.userId).first<any>()
    if (!existing) return c.json({ error: 'Profile not found' }, 404)

    const body = await c.req.json()
    const { stage_name, bio, category, sub_categories, industry, industries, languages,
            experience_years, city, state, profile_photo_url, profile_banner_url,
            portfolio_images, portfolio_videos, social_instagram, social_youtube,
            social_facebook, social_twitter, imdb_url } = body

    // Support both single industry (legacy) and multiple industries (new)
    const industriesJson = industries && Array.isArray(industries) && industries.length > 0
      ? JSON.stringify(industries)
      : (industry ? JSON.stringify([industry]) : (existing.industries || null))

    // For NOT NULL fields, fall back to existing DB value if not provided in request
    const finalCategory = category || existing.category || 'actor'

    await c.env.DB.prepare(`
      UPDATE artist_profiles SET
        stage_name = ?, bio = ?, category = ?, sub_categories = ?, industry = ?,
        industries = ?, languages = ?, experience_years = ?, city = ?, state = ?,
        profile_photo_url = ?, profile_banner_url = ?, portfolio_images = ?, portfolio_videos = ?,
        social_instagram = ?, social_youtube = ?, social_facebook = ?,
        social_twitter = ?, imdb_url = ?, updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
    `).bind(
      stage_name ?? existing.stage_name ?? null,
      bio ?? existing.bio ?? null,
      finalCategory,
      sub_categories ?? existing.sub_categories ?? null,
      industries && industries.length > 0 ? industries[0] : (industry || existing.industry || null),
      industriesJson,
      languages ?? existing.languages ?? null,
      experience_years ?? existing.experience_years ?? 0,
      city ?? existing.city ?? null,
      state ?? existing.state ?? null,
      profile_photo_url ?? existing.profile_photo_url ?? null,
      profile_banner_url ?? existing.profile_banner_url ?? null,
      portfolio_images ?? existing.portfolio_images ?? null,
      portfolio_videos ?? existing.portfolio_videos ?? null,
      social_instagram ?? existing.social_instagram ?? null,
      social_youtube ?? existing.social_youtube ?? null,
      social_facebook ?? existing.social_facebook ?? null,
      social_twitter ?? existing.social_twitter ?? null,
      imdb_url ?? existing.imdb_url ?? null,
      user.userId
    ).run()

    return c.json({ success: true, message: 'Profile updated successfully' })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
}

// PUT /api/artists/profile - Update own profile (legacy path)
artists.put('/profile', handleUpdateProfile)

// PUT /api/artists/my/profile - Update own profile (canonical path used by frontend/tests)
artists.put('/my/profile', handleUpdateProfile)

// GET /api/artists/my/profile - Get own profile
artists.get('/my/profile', async (c) => {
  try {
    const user = await getCurrentUser(c)
    if (!user || user.role !== 'artist') return c.json({ error: 'Artist access required' }, 403)

    const profile = await c.env.DB.prepare(`
      SELECT ap.*, u.name, u.email, u.phone, u.avatar_url
      FROM artist_profiles ap
      JOIN users u ON ap.user_id = u.id
      WHERE ap.user_id = ?
    `).bind(user.userId).first<any>()

    if (!profile) return c.json({ error: 'Profile not found' }, 404)

    const [rates, works, availability] = await Promise.all([
      c.env.DB.prepare('SELECT * FROM artist_rates WHERE artist_id = ?').bind(profile.id).all(),
      c.env.DB.prepare('SELECT * FROM artist_works WHERE artist_id = ? ORDER BY year DESC').bind(profile.id).all(),
      c.env.DB.prepare('SELECT * FROM artist_availability WHERE artist_id = ? AND date >= date("now") ORDER BY date ASC').bind(profile.id).all()
    ])

    return c.json({
      success: true,
      profile: { ...profile, rates: rates.results, works: works.results, availability: availability.results }
    })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// POST /api/artists/rates - Add/update rate
artists.post('/rates', async (c) => {
  try {
    const user = await getCurrentUser(c)
    if (!user || user.role !== 'artist') return c.json({ error: 'Artist access required' }, 403)

    const profile = await c.env.DB.prepare('SELECT id FROM artist_profiles WHERE user_id = ?').bind(user.userId).first<any>()
    if (!profile) return c.json({ error: 'Profile not found' }, 404)

    const body = await c.req.json()
    const { event_type, min_rate, max_rate } = body
    const duration_hours = body.duration_hours ?? 2
    const travel_included = body.travel_included ?? 0
    const notes = body.notes ?? null

    // Check if rate for this event_type already exists
    const existing = await c.env.DB.prepare(
      'SELECT id FROM artist_rates WHERE artist_id = ? AND event_type = ?'
    ).bind(profile.id, event_type).first<any>()

    if (existing) {
      // Update existing rate
      await c.env.DB.prepare(`
        UPDATE artist_rates SET
          min_rate = ?, max_rate = ?,
          duration_hours = ?, travel_included = ?,
          notes = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(min_rate, max_rate, duration_hours || 2, travel_included || 0, notes, existing.id).run()
    } else {
      // Insert new rate
      await c.env.DB.prepare(`
        INSERT INTO artist_rates (artist_id, event_type, min_rate, max_rate, duration_hours, travel_included, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).bind(profile.id, event_type, min_rate, max_rate, duration_hours || 2, travel_included || 0, notes).run()
    }

    return c.json({ success: true, message: 'Rate saved successfully' })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// DELETE /api/artists/rates/:id - Delete rate
artists.delete('/rates/:id', async (c) => {
  try {
    const user = await getCurrentUser(c)
    if (!user || user.role !== 'artist') return c.json({ error: 'Artist access required' }, 403)
    
    const profile = await c.env.DB.prepare('SELECT id FROM artist_profiles WHERE user_id = ?').bind(user.userId).first<any>()
    await c.env.DB.prepare('DELETE FROM artist_rates WHERE id = ? AND artist_id = ?').bind(c.req.param('id'), profile.id).run()
    
    return c.json({ success: true })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// POST /api/artists/works - Add work
artists.post('/works', async (c) => {
  try {
    const user = await getCurrentUser(c)
    if (!user || user.role !== 'artist') return c.json({ error: 'Artist access required' }, 403)

    const profile = await c.env.DB.prepare('SELECT id FROM artist_profiles WHERE user_id = ?').bind(user.userId).first<any>()
    if (!profile) return c.json({ error: 'Profile not found' }, 404)

    const body2 = await c.req.json()
    const { title, type, role, year } = body2
    const status = body2.status ?? 'released'
    const platform = body2.platform ?? null
    const poster_url = body2.poster_url ?? null
    const trailer_url = body2.trailer_url ?? null
    const description = body2.description ?? null

    const result = await c.env.DB.prepare(`
      INSERT INTO artist_works (artist_id, title, type, role, year, status, platform, poster_url, trailer_url, description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(profile.id, title, type, role, year, status, platform, poster_url, trailer_url, description).run()

    return c.json({ success: true, id: result.meta.last_row_id, message: 'Work added successfully' })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// PUT /api/artists/works/:id - Update work
artists.put('/works/:id', async (c) => {
  try {
    const user = await getCurrentUser(c)
    if (!user || user.role !== 'artist') return c.json({ error: 'Artist access required' }, 403)

    const profile = await c.env.DB.prepare('SELECT id FROM artist_profiles WHERE user_id = ?').bind(user.userId).first<any>()
    if (!profile) return c.json({ error: 'Profile not found' }, 404)

    const wb = await c.req.json()
    const title       = wb.title       ?? null
    const type        = wb.type        ?? null
    const role        = wb.role        ?? null
    const year        = wb.year        ?? null
    const status      = wb.status      ?? 'released'
    const platform    = wb.platform    ?? null
    const poster_url  = wb.poster_url  ?? null
    const trailer_url = wb.trailer_url ?? null
    const description = wb.description ?? null

    await c.env.DB.prepare(`
      UPDATE artist_works SET title=?, type=?, role=?, year=?, status=?, platform=?, poster_url=?, trailer_url=?, description=?
      WHERE id = ? AND artist_id = ?
    `).bind(title, type, role, year, status, platform, poster_url, trailer_url, description, c.req.param('id'), profile.id).run()

    return c.json({ success: true, message: 'Work updated successfully' })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// DELETE /api/artists/works/:id - Delete work
artists.delete('/works/:id', async (c) => {
  try {
    const user = await getCurrentUser(c)
    if (!user || user.role !== 'artist') return c.json({ error: 'Artist access required' }, 403)
    
    const profile = await c.env.DB.prepare('SELECT id FROM artist_profiles WHERE user_id = ?').bind(user.userId).first<any>()
    if (!profile) return c.json({ error: 'Profile not found' }, 404)

    // Check work exists before deleting
    const work = await c.env.DB.prepare('SELECT id FROM artist_works WHERE id = ? AND artist_id = ?').bind(c.req.param('id'), profile.id).first<any>()
    if (!work) return c.json({ error: 'Work not found' }, 404)

    await c.env.DB.prepare('DELETE FROM artist_works WHERE id = ? AND artist_id = ?').bind(c.req.param('id'), profile.id).run()
    
    return c.json({ success: true, message: 'Work deleted successfully' })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// POST /api/artists/availability - Set availability (bulk)
artists.post('/availability', async (c) => {
  try {
    const user = await getCurrentUser(c)
    if (!user || user.role !== 'artist') return c.json({ error: 'Artist access required' }, 403)

    const profile = await c.env.DB.prepare('SELECT id FROM artist_profiles WHERE user_id = ?').bind(user.userId).first<any>()
    if (!profile) return c.json({ error: 'Profile not found' }, 404)

    const rawBody = await c.req.json()
    // Support both flat single-date { date, status, note } and array { dates: [...] }
    let dates: Array<{ date: string; status?: string; note?: string }>
    if (Array.isArray(rawBody.dates)) {
      dates = rawBody.dates
    } else if (rawBody.date) {
      dates = [{ date: rawBody.date, status: rawBody.status, note: rawBody.note }]
    } else {
      return c.json({ error: 'Provide date or dates array' }, 400)
    }

    for (const item of dates) {
      await c.env.DB.prepare(`
        INSERT INTO artist_availability (artist_id, date, status, note)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(artist_id, date) DO UPDATE SET status = excluded.status, note = excluded.note
      `).bind(profile.id, item.date, item.status || 'available', item.note || null).run()
    }

    return c.json({ success: true, message: 'Availability updated' })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// GET /api/artists/bookings/my - Get artist's booking requests
artists.get('/bookings/my', async (c) => {
  try {
    const user = await getCurrentUser(c)
    if (!user || user.role !== 'artist') return c.json({ error: 'Artist access required' }, 403)

    const profile = await c.env.DB.prepare('SELECT id FROM artist_profiles WHERE user_id = ?').bind(user.userId).first<any>()
    if (!profile) return c.json({ error: 'Profile not found' }, 404)

    const { results } = await c.env.DB.prepare(`
      SELECT br.*, e.title as event_title, e.event_date, e.event_type, e.venue, e.city,
             u.name as organizer_name, u.phone as organizer_phone, u.email as organizer_email
      FROM booking_requests br
      JOIN events e ON br.event_id = e.id
      JOIN users u ON br.organizer_id = u.id
      WHERE br.artist_id = ?
      ORDER BY br.created_at DESC
    `).bind(profile.id).all()

    return c.json({ success: true, bookings: results })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// PUT /api/artists/bookings/:id/respond - Accept/Reject booking
artists.put('/bookings/:id/respond', async (c) => {
  try {
    const user = await getCurrentUser(c)
    if (!user || user.role !== 'artist') return c.json({ error: 'Artist access required' }, 403)

    const profile = await c.env.DB.prepare('SELECT id FROM artist_profiles WHERE user_id = ?').bind(user.userId).first<any>()
    const { status, note } = await c.req.json() // status: 'accepted' or 'rejected'

    if (!['accepted', 'rejected'].includes(status)) {
      return c.json({ error: 'Status must be accepted or rejected' }, 400)
    }

    const booking = await c.env.DB.prepare('SELECT * FROM booking_requests WHERE id = ? AND artist_id = ?').bind(c.req.param('id'), profile.id).first<any>()
    if (!booking) return c.json({ error: 'Booking not found' }, 404)

    await c.env.DB.prepare(`
      UPDATE booking_requests SET status = ?, artist_response_note = ?, responded_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(status, note || null, booking.id).run()

    // Notify organizer
    await c.env.DB.prepare(`
      INSERT INTO notifications (user_id, title, message, type, link)
      VALUES (?, ?, ?, ?, ?)
    `).bind(
      booking.organizer_id,
      status === 'accepted' ? '🎉 Artist Accepted Your Request!' : 'Artist Declined Request',
      status === 'accepted' 
        ? `Great news! Your booking request has been accepted. You can now confirm and make payment.`
        : `The artist has declined your booking request. ${note || ''}`,
      status === 'accepted' ? 'success' : 'warning',
      `/events/${booking.event_id}`
    ).run()

    return c.json({ success: true, message: `Booking ${status} successfully` })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// GET /api/artists/referral/info - Get my referral info + earnings
artists.get('/referral/info', async (c) => {
  try {
    const user = await getCurrentUser(c)
    if (!user || user.role !== 'artist') return c.json({ error: 'Artist access required' }, 403)

    // Get referral code
    const me = await c.env.DB.prepare('SELECT id, name, referral_code FROM users WHERE id = ?').bind(user.userId).first<any>()
    if (!me) return c.json({ error: 'User not found' }, 404)

    // Generate referral code if missing
    if (!me.referral_code) {
      const code = 'AH' + Math.random().toString(36).substring(2, 8).toUpperCase()
      await c.env.DB.prepare('UPDATE users SET referral_code = ? WHERE id = ?').bind(code, user.userId).run()
      me.referral_code = code
    }

    // Count artists referred by me
    const referred = await c.env.DB.prepare(`
      SELECT u.id, u.name, u.email, u.created_at,
             ap.approval_status, ap.stage_name
      FROM users u
      LEFT JOIN artist_profiles ap ON ap.user_id = u.id
      WHERE u.referred_by = ?
    `).bind(user.userId).all()

    // Referral commissions
    const commissions = await c.env.DB.prepare(`
      SELECT rc.*, e.title as event_title, e.event_date,
             ru.name as referred_artist_name
      FROM referral_commissions rc
      JOIN events e ON rc.event_id = e.id
      JOIN users ru ON rc.referred_user_id = ru.id
      WHERE rc.referrer_id = ?
      ORDER BY rc.created_at DESC
    `).bind(user.userId).all()

    const totalEarned = commissions.results.filter((c: any) => c.status === 'paid')
      .reduce((sum: number, c: any) => sum + (c.commission_amount || 0), 0)
    const totalPending = commissions.results.filter((c: any) => c.status === 'pending')
      .reduce((sum: number, c: any) => sum + (c.commission_amount || 0), 0)

    return c.json({
      success: true,
      referral_code: me.referral_code,
      referred_artists: referred.results,
      commissions: commissions.results,
      total_earned: totalEarned,
      total_pending: totalPending
    })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

export default artists

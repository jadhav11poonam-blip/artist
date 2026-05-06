// Payments Routes - ArtistHub
import { Hono } from 'hono'
import { Bindings } from '../types'
import { verifyJWT, getAuthToken } from '../utils/auth'

const payments = new Hono<{ Bindings: Bindings }>()

async function getCurrentUser(c: any) {
  const token = getAuthToken(c.req.header('Authorization'))
  if (!token) return null
  return verifyJWT(token, c.env.JWT_SECRET || 'ah_secret_2024')
}

// POST /api/payments/process - Process payment (simulate)
payments.post('/process', async (c) => {
  try {
    const user = await getCurrentUser(c)
    if (!user || user.role !== 'organizer') return c.json({ error: 'Organizer access required' }, 403)

    const { booking_id, payment_method, card_number, upi_id } = await c.req.json()

    const payment = await c.env.DB.prepare(`
      SELECT p.*, e.title as event_title, e.event_date
      FROM payments p
      JOIN events e ON p.event_id = e.id
      WHERE p.booking_id = ? AND p.organizer_id = ? AND p.payment_status = 'pending'
    `).bind(booking_id, user.userId).first<any>()

    if (!payment) return c.json({ error: 'Payment not found or already processed' }, 404)

    // Simulate payment processing (in prod: integrate Razorpay/PayU/Stripe)
    const transactionId = 'AH' + Date.now() + Math.random().toString(36).substring(2, 8).toUpperCase()

    await c.env.DB.prepare(`
      UPDATE payments SET
        payment_status = 'paid_to_platform',
        payment_method = ?,
        transaction_id = ?,
        paid_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(payment_method || 'upi', transactionId, payment.id).run()

    // Lock artist's date
    const booking = await c.env.DB.prepare('SELECT * FROM booking_requests WHERE id = ?').bind(booking_id).first<any>()
    const event = await c.env.DB.prepare('SELECT * FROM events WHERE id = ?').bind(payment.event_id).first<any>()
    
    if (booking && event) {
      await c.env.DB.prepare(`
        INSERT INTO artist_availability (artist_id, date, status, note)
        VALUES (?, ?, 'booked', ?)
        ON CONFLICT(artist_id, date) DO UPDATE SET status = 'booked', note = excluded.note
      `).bind(booking.artist_id, event.event_date, `Booked for event: ${event.title}`).run()
    }

    // Notify admin about payment received
    await c.env.DB.prepare(`
      INSERT INTO notifications (user_id, title, message, type, link)
      VALUES (1, ?, ?, ?, ?)
    `).bind(
      '💰 Payment Received!',
      `Payment of ₹${payment.total_amount.toLocaleString()} received for event "${payment.event_title}". Transaction: ${transactionId}`,
      'success',
      '/admin/payments'
    ).run()

    // Notify artist
    const artistProfile = await c.env.DB.prepare('SELECT user_id FROM artist_profiles WHERE id = ?').bind(payment.artist_id).first<any>()
    if (artistProfile) {
      await c.env.DB.prepare(`
        INSERT INTO notifications (user_id, title, message, type)
        VALUES (?, ?, ?, ?)
      `).bind(
        artistProfile.user_id,
        '✅ Payment Received by Platform',
        `Payment for "${payment.event_title}" has been received by the platform. You will receive ₹${payment.artist_amount.toLocaleString()} (90%) after event completion.`,
        'success'
      ).run()
    }

    return c.json({
      success: true,
      transaction_id: transactionId,
      message: 'Payment processed successfully! Your payment is held by the platform and will be released to artist after event completion.',
      payment_summary: {
        total_paid: payment.total_amount,
        platform_fee: payment.platform_fee,
        artist_gets: payment.artist_amount,
        transaction_id: transactionId
      }
    })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// GET /api/payments/my - Get organizer's payments
payments.get('/my', async (c) => {
  try {
    const user = await getCurrentUser(c)
    if (!user) return c.json({ error: 'Auth required' }, 401)

    let query: string
    let params: any[]

    if (user.role === 'organizer') {
      query = `
        SELECT p.*, e.title as event_title, e.event_date, au.name as artist_name
        FROM payments p
        JOIN events e ON p.event_id = e.id
        JOIN artist_profiles ap ON p.artist_id = ap.id
        JOIN users au ON ap.user_id = au.id
        WHERE p.organizer_id = ?
        ORDER BY p.created_at DESC
      `
      params = [user.userId]
    } else if (user.role === 'artist') {
      query = `
        SELECT p.*, e.title as event_title, e.event_date, ou.name as organizer_name
        FROM payments p
        JOIN events e ON p.event_id = e.id
        JOIN users ou ON p.organizer_id = ou.id
        JOIN artist_profiles ap ON p.artist_id = ap.id
        WHERE ap.user_id = ?
        ORDER BY p.created_at DESC
      `
      params = [user.userId]
    } else {
      return c.json({ error: 'Access denied' }, 403)
    }

    const { results } = await c.env.DB.prepare(query).bind(...params).all()
    return c.json({ success: true, payments: results })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// POST /api/payments/cancel/:booking_id - Cancel booking with 50% refund policy
payments.post('/cancel/:booking_id', async (c) => {
  try {
    const user = await getCurrentUser(c)
    if (!user) return c.json({ error: 'Authentication required' }, 401)

    const bookingId = c.req.param('booking_id')
    const { reason } = await c.req.json().catch(() => ({ reason: 'No reason provided' }))

    // Get booking + payment info
    const booking = await c.env.DB.prepare(`
      SELECT br.*, e.title as event_title, e.event_date, e.organizer_id,
             ap.user_id as artist_user_id, ou.name as organizer_name,
             au.name as artist_name
      FROM booking_requests br
      JOIN events e ON br.event_id = e.id
      JOIN artist_profiles ap ON br.artist_id = ap.id
      JOIN users ou ON e.organizer_id = ou.id
      JOIN users au ON ap.user_id = au.id
      WHERE br.id = ?
    `).bind(bookingId).first<any>()

    if (!booking) return c.json({ error: 'Booking not found' }, 404)

    // Permission check: only organizer of that event OR admin can cancel
    if (user.role !== 'super_admin' && booking.organizer_id !== user.userId) {
      return c.json({ error: 'You do not have permission to cancel this booking' }, 403)
    }

    // Already cancelled?
    if (booking.status === 'cancelled') {
      return c.json({ error: 'Booking is already cancelled' }, 400)
    }

    // Get payment record (if payment was made)
    const payment = await c.env.DB.prepare(
      "SELECT * FROM payments WHERE booking_id = ? AND payment_status NOT IN ('refunded','cancelled')"
    ).bind(bookingId).first<any>()

    let refundAmount = 0
    let refundNote = 'No payment was made — no refund applicable.'

    if (payment) {
      // 50% refund policy
      refundAmount = Math.round(payment.total_amount * 0.5)
      refundNote = `50% refund of ₹${refundAmount.toLocaleString()} will be processed from total ₹${payment.total_amount.toLocaleString()}.`

      // Mark payment as refunded
      await c.env.DB.prepare(`
        UPDATE payments SET
          payment_status = 'refunded',
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(payment.id).run()
    }

    // Cancel the booking
    await c.env.DB.prepare(`
      UPDATE booking_requests SET
        status = 'cancelled',
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(bookingId).run()

    // Update event status back to open
    await c.env.DB.prepare(`
      UPDATE events SET status = 'open', updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND status IN ('confirmed', 'artists_requested')
    `).bind(booking.event_id).run()

    // Free artist's date if it was locked
    if (payment) {
      await c.env.DB.prepare(`
        DELETE FROM artist_availability
        WHERE artist_id = ? AND date = ? AND status = 'booked'
      `).bind(booking.artist_id, booking.event_date).run()
    }

    // Notify organizer
    await c.env.DB.prepare(`
      INSERT INTO notifications (user_id, title, message, type)
      VALUES (?, ?, ?, ?)
    `).bind(
      booking.organizer_id,
      '❌ Booking Cancelled',
      `Booking for "${booking.event_title}" with ${booking.artist_name} has been cancelled. ${refundNote}`,
      'warning'
    ).run()

    // Notify artist
    await c.env.DB.prepare(`
      INSERT INTO notifications (user_id, title, message, type)
      VALUES (?, ?, ?, ?)
    `).bind(
      booking.artist_user_id,
      '❌ Booking Cancelled',
      `Your booking for "${booking.event_title}" on ${booking.event_date} has been cancelled by the organizer. Reason: ${reason}`,
      'warning'
    ).run()

    // Notify admin
    await c.env.DB.prepare(`
      INSERT INTO notifications (user_id, title, message, type)
      VALUES (1, ?, ?, ?)
    `).bind(
      '🔔 Booking Cancelled',
      `Booking #${bookingId} for "${booking.event_title}" cancelled. ${refundNote} Reason: ${reason}`,
      'warning'
    ).run()

    return c.json({
      success: true,
      message: 'Booking cancelled successfully.',
      refund_amount: refundAmount,
      refund_note: refundNote,
      cancelled_booking_id: parseInt(bookingId)
    })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// GET /api/notifications - Get user notifications
payments.get('/notifications', async (c) => {
  try {
    const user = await getCurrentUser(c)
    if (!user) return c.json({ error: 'Auth required' }, 401)

    const { results } = await c.env.DB.prepare(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20'
    ).bind(user.userId).all()

    // Mark as read
    await c.env.DB.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0').bind(user.userId).run()

    return c.json({ success: true, notifications: results })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

export default payments

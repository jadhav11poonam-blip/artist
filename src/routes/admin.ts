// Admin Routes - Book My Artist
import { Hono } from 'hono'
import { Bindings } from '../types'
import { verifyJWT, getAuthToken } from '../utils/auth'

const admin = new Hono<{ Bindings: Bindings }>()

async function requireAdmin(c: any) {
  const token = getAuthToken(c.req.header('Authorization'))
  if (!token) return null
  const user = await verifyJWT(token, c.env.JWT_SECRET || 'bma_secret_2024')
  if (!user || user.role !== 'super_admin') return null
  return user
}

// GET /api/admin/dashboard - Stats
admin.get('/dashboard', async (c) => {
  try {
    const user = await requireAdmin(c)
    if (!user) return c.json({ error: 'Admin access required' }, 403)

    const [totalArtists, pendingArtists, totalOrganizers, totalEvents, totalBookings, totalRevenue] = await Promise.all([
      c.env.DB.prepare("SELECT COUNT(*) as count FROM artist_profiles WHERE approval_status = 'approved'").first<any>(),
      c.env.DB.prepare("SELECT COUNT(*) as count FROM artist_profiles WHERE approval_status = 'pending'").first<any>(),
      c.env.DB.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'organizer'").first<any>(),
      c.env.DB.prepare("SELECT COUNT(*) as count FROM events").first<any>(),
      c.env.DB.prepare("SELECT COUNT(*) as count FROM booking_requests WHERE status = 'confirmed'").first<any>(),
      c.env.DB.prepare("SELECT COALESCE(SUM(platform_fee), 0) as total FROM payments WHERE payment_status != 'refunded'").first<any>()
    ])

    const { results: recentArtists } = await c.env.DB.prepare(`
      SELECT ap.*, u.name, u.email, u.phone, u.created_at as registered_at
      FROM artist_profiles ap
      JOIN users u ON ap.user_id = u.id
      WHERE ap.approval_status = 'pending'
      ORDER BY u.created_at DESC LIMIT 5
    `).all()

    const { results: recentEvents } = await c.env.DB.prepare(`
      SELECT e.*, u.name as organizer_name
      FROM events e JOIN users u ON e.organizer_id = u.id
      ORDER BY e.created_at DESC LIMIT 5
    `).all()

    return c.json({
      success: true,
      stats: {
        total_artists: totalArtists?.count || 0,
        pending_artists: pendingArtists?.count || 0,
        total_organizers: totalOrganizers?.count || 0,
        total_events: totalEvents?.count || 0,
        confirmed_bookings: totalBookings?.count || 0,
        platform_revenue: totalRevenue?.total || 0
      },
      recent_pending_artists: recentArtists,
      recent_events: recentEvents
    })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// GET /api/admin/artists - List all artists with filters
admin.get('/artists', async (c) => {
  try {
    const user = await requireAdmin(c)
    if (!user) return c.json({ error: 'Admin access required' }, 403)

    const { status, category, search } = c.req.query()

    let query = `
      SELECT ap.*, u.name, u.email, u.phone, u.created_at as registered_at
      FROM artist_profiles ap
      JOIN users u ON ap.user_id = u.id
      WHERE 1=1
    `
    const params: any[] = []

    if (status) { query += ' AND ap.approval_status = ?'; params.push(status) }
    if (category) { query += ' AND ap.category = ?'; params.push(category) }
    if (search) { query += ' AND (u.name LIKE ? OR ap.stage_name LIKE ? OR u.email LIKE ?)'; params.push(`%${search}%`, `%${search}%`, `%${search}%`) }

    query += ' ORDER BY u.created_at DESC'

    const { results } = await c.env.DB.prepare(query).bind(...params).all()
    return c.json({ success: true, artists: results })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// PUT /api/admin/artists/:id/approve - Approve artist
admin.put('/artists/:id/approve', async (c) => {
  try {
    const user = await requireAdmin(c)
    if (!user) return c.json({ error: 'Admin access required' }, 403)

    const artistId = c.req.param('id')
    const { note } = await c.req.json().catch(() => ({ note: '' }))

    const profile = await c.env.DB.prepare(
      'SELECT ap.*, u.email, u.name FROM artist_profiles ap JOIN users u ON ap.user_id = u.id WHERE ap.user_id = ?'
    ).bind(artistId).first<any>()

    if (!profile) return c.json({ error: 'Artist not found' }, 404)

    await c.env.DB.prepare(`
      UPDATE artist_profiles SET
        approval_status = 'approved', approval_note = ?, approved_by = ?, approved_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
    `).bind(note || 'Approved by admin', user.userId, artistId).run()

    // Notify artist
    await c.env.DB.prepare(`
      INSERT INTO notifications (user_id, title, message, type, link)
      VALUES (?, ?, ?, ?, ?)
    `).bind(
      parseInt(artistId),
      '🎉 Profile Approved!',
      'Congratulations! Your artist profile has been approved. You are now listed on Book My Artist!',
      'success',
      '/artist/dashboard'
    ).run()

    return c.json({ success: true, message: `Artist ${profile.name} approved successfully!` })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// PUT /api/admin/artists/:id/reject - Reject artist
admin.put('/artists/:id/reject', async (c) => {
  try {
    const user = await requireAdmin(c)
    if (!user) return c.json({ error: 'Admin access required' }, 403)

    const artistId = c.req.param('id')
    const { note } = await c.req.json()

    await c.env.DB.prepare(`
      UPDATE artist_profiles SET
        approval_status = 'rejected', approval_note = ?, approved_by = ?, approved_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
    `).bind(note || 'Rejected by admin', user.userId, artistId).run()

    const artist = await c.env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(artistId).first<any>()
    if (artist) {
      await c.env.DB.prepare(`
        INSERT INTO notifications (user_id, title, message, type)
        VALUES (?, ?, ?, ?)
      `).bind(parseInt(artistId), 'Profile Review Update', `Your artist profile application was not approved. Reason: ${note}`, 'warning').run()
    }

    return c.json({ success: true, message: 'Artist rejected' })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// PUT /api/admin/artists/:id/feature - Toggle featured
admin.put('/artists/:id/feature', async (c) => {
  try {
    const user = await requireAdmin(c)
    if (!user) return c.json({ error: 'Admin access required' }, 403)

    const profile = await c.env.DB.prepare('SELECT is_featured FROM artist_profiles WHERE user_id = ?').bind(c.req.param('id')).first<any>()
    if (!profile) return c.json({ error: 'Artist not found' }, 404)

    const newFeatured = profile.is_featured ? 0 : 1
    await c.env.DB.prepare('UPDATE artist_profiles SET is_featured = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?').bind(newFeatured, c.req.param('id')).run()

    return c.json({ success: true, is_featured: newFeatured })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// GET /api/admin/users - List all users
admin.get('/users', async (c) => {
  try {
    const user = await requireAdmin(c)
    if (!user) return c.json({ error: 'Admin access required' }, 403)

    const { role, search } = c.req.query()
    let query = 'SELECT id, email, name, role, phone, is_active, created_at FROM users WHERE 1=1'
    const params: any[] = []

    if (role) { query += ' AND role = ?'; params.push(role) }
    if (search) { query += ' AND (name LIKE ? OR email LIKE ?)'; params.push(`%${search}%`, `%${search}%`) }

    query += ' ORDER BY created_at DESC'
    const { results } = await c.env.DB.prepare(query).bind(...params).all()
    return c.json({ success: true, users: results })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// GET /api/admin/payments - All payments
admin.get('/payments', async (c) => {
  try {
    const user = await requireAdmin(c)
    if (!user) return c.json({ error: 'Admin access required' }, 403)

    const { results } = await c.env.DB.prepare(`
      SELECT p.*, e.title as event_title, e.event_date,
             ou.name as organizer_name, au.name as artist_name
      FROM payments p
      JOIN events e ON p.event_id = e.id
      JOIN users ou ON p.organizer_id = ou.id
      JOIN artist_profiles ap ON p.artist_id = ap.id
      JOIN users au ON ap.user_id = au.id
      ORDER BY p.created_at DESC
    `).all()

    return c.json({ success: true, payments: results })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// PUT /api/admin/payments/:id/release - Release payment to artist
admin.put('/payments/:id/release', async (c) => {
  try {
    const user = await requireAdmin(c)
    if (!user) return c.json({ error: 'Admin access required' }, 403)

    const payment = await c.env.DB.prepare('SELECT * FROM payments WHERE id = ?').bind(c.req.param('id')).first<any>()
    if (!payment) return c.json({ error: 'Payment not found' }, 404)

    await c.env.DB.prepare(`
      UPDATE payments SET payment_status = 'released_to_artist', released_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(c.req.param('id')).run()

    // Update event status
    await c.env.DB.prepare("UPDATE events SET status = 'completed', updated_at = CURRENT_TIMESTAMP WHERE id = ?").bind(payment.event_id).run()
    await c.env.DB.prepare("UPDATE artist_profiles SET total_bookings = total_bookings + 1 WHERE id = ?").bind(payment.artist_id).run()

    // Notify artist
    const artistProfile = await c.env.DB.prepare('SELECT user_id FROM artist_profiles WHERE id = ?').bind(payment.artist_id).first<any>()
    if (artistProfile) {
      await c.env.DB.prepare(`
        INSERT INTO notifications (user_id, title, message, type)
        VALUES (?, ?, ?, ?)
      `).bind(
        artistProfile.user_id,
        '💰 Payment Released!',
        `₹${payment.artist_amount.toLocaleString()} has been released to your account (90% of total ₹${payment.total_amount.toLocaleString()}).`,
        'success'
      ).run()

      // ---- Referral Commission (2%) ----
      // Check if this artist was referred by someone
      const artistUser = await c.env.DB.prepare(
        'SELECT id, referred_by FROM users WHERE id = ?'
      ).bind(artistProfile.user_id).first<any>()

      if (artistUser && artistUser.referred_by) {
        const commissionAmount = Math.floor(payment.total_amount * 0.02) // 2% of total

        // Create referral commission record
        await c.env.DB.prepare(`
          INSERT INTO referral_commissions
            (referrer_id, referred_user_id, payment_id, event_id, total_event_amount, commission_rate, commission_amount, status)
          VALUES (?, ?, ?, ?, ?, 2.0, ?, 'pending')
        `).bind(
          artistUser.referred_by,
          artistUser.id,
          payment.id,
          payment.event_id,
          payment.total_amount,
          commissionAmount
        ).run()

        // Notify referrer
        await c.env.DB.prepare(`
          INSERT INTO notifications (user_id, title, message, type)
          VALUES (?, ?, ?, ?)
        `).bind(
          artistUser.referred_by,
          '🎁 Referral Commission Earned!',
          `You earned ₹${commissionAmount.toLocaleString()} (2%) referral commission from an event completed by your referred artist! Total event value: ₹${payment.total_amount.toLocaleString()}.`,
          'success'
        ).run()
      }
    }

    return c.json({ success: true, message: 'Payment released to artist successfully!' })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// GET /api/admin/events - All events
admin.get('/events', async (c) => {
  try {
    const user = await requireAdmin(c)
    if (!user) return c.json({ error: 'Admin access required' }, 403)

    const { results } = await c.env.DB.prepare(`
      SELECT e.*, u.name as organizer_name,
        (SELECT COUNT(*) FROM booking_requests WHERE event_id = e.id) as request_count
      FROM events e JOIN users u ON e.organizer_id = u.id
      ORDER BY e.created_at DESC
    `).all()

    return c.json({ success: true, events: results })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// PUT /api/admin/artists/:id/reset-password - Reset artist password
admin.put('/artists/:id/reset-password', async (c) => {
  try {
    const user = await requireAdmin(c)
    if (!user) return c.json({ error: 'Admin access required' }, 403)

    const artistId = c.req.param('id')
    const { new_password } = await c.req.json()

    if (!new_password || new_password.length < 6) {
      return c.json({ error: 'New password must be at least 6 characters' }, 400)
    }

    // Check if user exists
    const targetUser = await c.env.DB.prepare(
      'SELECT id, name, email FROM users WHERE id = ?'
    ).bind(artistId).first<any>()

    if (!targetUser) return c.json({ error: 'User not found' }, 404)

    // Hash the new password
    const { hashPassword } = await import('../utils/auth')
    const hashed = await hashPassword(new_password)

    // Update password
    await c.env.DB.prepare(
      'UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
    ).bind(hashed, artistId).run()

    // Notify the artist
    await c.env.DB.prepare(`
      INSERT INTO notifications (user_id, title, message, type)
      VALUES (?, ?, ?, ?)
    `).bind(
      parseInt(artistId),
      '🔐 Password Reset by Admin',
      'Your account password has been reset by the administrator. Please login with your new password and change it immediately.',
      'warning'
    ).run()

    return c.json({
      success: true,
      message: `Password reset successfully for ${targetUser.name} (${targetUser.email})`
    })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// GET /api/admin/referrals - All referral commissions
admin.get('/referrals', async (c) => {
  try {
    const user = await requireAdmin(c)
    if (!user) return c.json({ error: 'Admin access required' }, 403)

    const { results } = await c.env.DB.prepare(`
      SELECT rc.*,
             ru.name as referrer_name, ru.email as referrer_email,
             rdu.name as referred_name,
             e.title as event_title, e.event_date
      FROM referral_commissions rc
      JOIN users ru ON rc.referrer_id = ru.id
      JOIN users rdu ON rc.referred_user_id = rdu.id
      JOIN events e ON rc.event_id = e.id
      ORDER BY rc.created_at DESC
    `).all()

    const totalPending = results.reduce((sum: number, r: any) => r.status === 'pending' ? sum + r.commission_amount : sum, 0)
    const totalPaid = results.reduce((sum: number, r: any) => r.status === 'paid' ? sum + r.commission_amount : sum, 0)

    return c.json({ success: true, commissions: results, total_pending: totalPending, total_paid: totalPaid })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// PUT /api/admin/referrals/:id/pay - Mark referral commission as paid
admin.put('/referrals/:id/pay', async (c) => {
  try {
    const user = await requireAdmin(c)
    if (!user) return c.json({ error: 'Admin access required' }, 403)

    const comm = await c.env.DB.prepare('SELECT * FROM referral_commissions WHERE id = ?').bind(c.req.param('id')).first<any>()
    if (!comm) return c.json({ error: 'Commission not found' }, 404)
    if (comm.status === 'paid') return c.json({ error: 'Already paid' }, 400)

    await c.env.DB.prepare(
      "UPDATE referral_commissions SET status = 'paid', paid_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(c.req.param('id')).run()

    await c.env.DB.prepare(`
      INSERT INTO notifications (user_id, title, message, type)
      VALUES (?, ?, ?, ?)
    `).bind(
      comm.referrer_id,
      '✅ Referral Commission Paid!',
      `₹${comm.commission_amount.toLocaleString()} referral commission has been paid to your account!`,
      'success'
    ).run()

    return c.json({ success: true, message: `₹${comm.commission_amount} referral commission marked as paid!` })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

// GET /api/admin/notifications - Admin notifications
admin.get('/notifications', async (c) => {
  try {
    const user = await requireAdmin(c)
    if (!user) return c.json({ error: 'Admin access required' }, 403)

    const { results } = await c.env.DB.prepare(
      'SELECT * FROM notifications WHERE user_id = 1 ORDER BY created_at DESC LIMIT 50'
    ).all()

    return c.json({ success: true, notifications: results })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

export default admin

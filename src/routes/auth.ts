// Auth Routes - Book My Artist
import { Hono } from 'hono'
import { Bindings } from '../types'
import { hashPassword, verifyPassword, createJWT } from '../utils/auth'

const auth = new Hono<{ Bindings: Bindings }>()

// POST /api/auth/register - Register new user (artist or organizer)
auth.post('/register', async (c) => {
  try {
    const { email, password, name, phone, role, referral_code } = await c.req.json()
    
    if (!email || !password || !name || !role) {
      return c.json({ error: 'Email, password, name and role are required' }, 400)
    }
    
    if (!['artist', 'organizer'].includes(role)) {
      return c.json({ error: 'Role must be artist or organizer' }, 400)
    }
    
    if (password.length < 6) {
      return c.json({ error: 'Password must be at least 6 characters' }, 400)
    }

    const existing = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first()
    if (existing) {
      return c.json({ error: 'Email already registered' }, 409)
    }

    // Find referrer if referral_code provided
    let referrerId: number | null = null
    if (referral_code) {
      const referrer = await c.env.DB.prepare('SELECT id FROM users WHERE referral_code = ?').bind(referral_code.trim().toUpperCase()).first<any>()
      if (referrer) referrerId = referrer.id
    }

    // Generate unique referral code for new user
    const newReferralCode = 'BMA' + Math.random().toString(36).substring(2, 8).toUpperCase()

    const hash = await hashPassword(password)
    
    const result = await c.env.DB.prepare(
      'INSERT INTO users (email, password_hash, role, name, phone, referral_code, referred_by) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).bind(email, hash, role, name, phone || null, newReferralCode, referrerId).run()

    const userId = result.meta.last_row_id

    // If artist, create empty profile
    if (role === 'artist') {
      await c.env.DB.prepare(
        'INSERT INTO artist_profiles (user_id, category, approval_status) VALUES (?, ?, ?)'
      ).bind(userId, 'actor', 'pending').run()
      
      // Notify admin
      await c.env.DB.prepare(
        'INSERT INTO notifications (user_id, title, message, type, link) VALUES (1, ?, ?, ?, ?)'
      ).bind(
        'New Artist Registration',
        `${name} has registered as an artist and is awaiting approval.${referrerId ? ` (Referred by user #${referrerId})` : ''}`,
        'info',
        `/admin/artists/${userId}`
      ).run()

      // Notify referrer if any
      if (referrerId) {
        await c.env.DB.prepare(
          'INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)'
        ).bind(
          referrerId,
          '🎉 New Artist Joined via Your Referral!',
          `${name} has registered as an artist using your referral link! You'll earn 2% commission on every event they complete on our platform.`,
          'success'
        ).run()
      }
    }

    const token = await createJWT(
      { userId: Number(userId), email, role, name },
      c.env.JWT_SECRET || 'bma_secret_2024'
    )

    return c.json({
      success: true,
      message: role === 'artist' ? 'Registration successful! Awaiting admin approval.' : 'Registration successful!',
      token,
      user: { id: userId, email, role, name, phone }
    })
  } catch (e: any) {
    return c.json({ error: 'Registration failed: ' + e.message }, 500)
  }
})

// POST /api/auth/login
auth.post('/login', async (c) => {
  try {
    const { email, password } = await c.req.json()
    
    if (!email || !password) {
      return c.json({ error: 'Email and password required' }, 400)
    }

    // Check super admin
    const adminEmail = c.env.ADMIN_EMAIL || 'admin@bookmyartist.in'
    const adminPass = c.env.ADMIN_PASSWORD || 'Admin@123'
    
    if (email === adminEmail && password === adminPass) {
      const token = await createJWT(
        { userId: 1, email, role: 'super_admin', name: 'Super Admin' },
        c.env.JWT_SECRET || 'bma_secret_2024'
      )
      return c.json({
        success: true,
        token,
        user: { id: 1, email, role: 'super_admin', name: 'Super Admin' }
      })
    }

    const user = await c.env.DB.prepare(
      'SELECT * FROM users WHERE email = ? AND is_active = 1'
    ).bind(email).first<any>()

    if (!user) {
      return c.json({ error: 'Invalid email or password' }, 401)
    }

    const valid = await verifyPassword(password, user.password_hash)
    if (!valid) {
      return c.json({ error: 'Invalid email or password' }, 401)
    }

    // Check artist approval
    if (user.role === 'artist') {
      const profile = await c.env.DB.prepare(
        'SELECT approval_status FROM artist_profiles WHERE user_id = ?'
      ).bind(user.id).first<any>()
      
      if (profile && profile.approval_status === 'pending') {
        return c.json({ error: 'Your artist profile is pending approval. Please wait for admin review.' }, 403)
      }
      if (profile && profile.approval_status === 'rejected') {
        return c.json({ error: 'Your artist application has been rejected. Contact support.' }, 403)
      }
    }

    const token = await createJWT(
      { userId: user.id, email: user.email, role: user.role, name: user.name },
      c.env.JWT_SECRET || 'bma_secret_2024'
    )

    return c.json({
      success: true,
      token,
      user: { id: user.id, email: user.email, role: user.role, name: user.name, phone: user.phone, avatar_url: user.avatar_url }
    })
  } catch (e: any) {
    return c.json({ error: 'Login failed: ' + e.message }, 500)
  }
})

// GET /api/auth/me - Get current user
auth.get('/me', async (c) => {
  try {
    const authHeader = c.req.header('Authorization')
    if (!authHeader) return c.json({ error: 'No token' }, 401)
    
    const { verifyJWT, getAuthToken } = await import('../utils/auth')
    const token = getAuthToken(authHeader)
    if (!token) return c.json({ error: 'Invalid token format' }, 401)
    
    const payload = await verifyJWT(token, c.env.JWT_SECRET || 'bma_secret_2024')
    if (!payload) return c.json({ error: 'Invalid or expired token' }, 401)

    let userData: any = { id: payload.userId, email: payload.email, role: payload.role, name: payload.name }

    if (payload.role === 'artist') {
      const profile = await c.env.DB.prepare(
        'SELECT * FROM artist_profiles WHERE user_id = ?'
      ).bind(payload.userId).first<any>()
      userData.profile = profile
    }

    return c.json({ success: true, user: userData })
  } catch (e: any) {
    return c.json({ error: e.message }, 500)
  }
})

export default auth

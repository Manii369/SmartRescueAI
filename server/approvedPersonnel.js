export const createRequireApprovedPersonnel = (supabaseAdmin, validRoles) => async (req, res, next) => {
  if (!supabaseAdmin) {
    res.status(503).json({ error: 'Supabase server authentication is not configured for protected operations.' })
    return
  }

  const token = (req.get('authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) {
    res.status(401).json({ error: 'Sign in with an approved response-personnel account to access protected operations.' })
    return
  }

  const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token)
  if (authError || !user) {
    res.status(401).json({ error: 'Your session is invalid or expired.' })
    return
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('id, role, authorization_status')
    .eq('id', user.id)
    .maybeSingle()

  if (profileError) {
    console.error('TRANSCRIPT PROFILE VERIFICATION ERROR:', profileError.message)
    res.status(500).json({ error: 'Unable to verify response-personnel authorization.' })
    return
  }

  if (!profile || profile.authorization_status !== 'APPROVED' || !validRoles.has(profile.role)) {
    res.status(403).json({ error: 'Approved response-personnel access is required.' })
    return
  }

  req.authorizedUser = { id: user.id, role: profile.role }
  next()
}

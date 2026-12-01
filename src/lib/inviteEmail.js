const SIGN_UP_PATH = '/sign-up'

export function inviteContent({ fullName, email, institutionName }) {
  const name = fullName?.trim() || 'there'
  const institution = institutionName?.trim() || 'your institution'
  const link = `${window.location.origin}${SIGN_UP_PATH}`
  const subject = `Your ClassTrack invitation from ${institution}`
  const body = [
    `Hello ${name},`,
    '',
    `${institution} invited you to ClassTrack.`,
    '',
    `Sign up with this exact email: ${email}`,
    `Use this exact name: ${fullName?.trim() || name}`,
    '',
    `Open ClassTrack: ${link}`,
    '',
    'If you were not expecting this invitation, you can ignore this email.',
  ].join('\n')
  return { subject, body, link }
}

export function openInviteEmail({ fullName, email, institutionName }) {
  const { subject, body } = inviteContent({ fullName, email, institutionName })
  const href = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  window.location.href = href
  return 'mailto'
}

/**
 * Sends the invitation through EmailJS when it is configured, otherwise opens
 * the user's mail app with a pre-filled message. EmailJS only needs its public
 * key in the browser, so no secret is exposed.
 */
export async function sendInviteEmail({ fullName, email, institutionName }) {
  const serviceId = import.meta.env.VITE_EMAILJS_SERVICE_ID
  const templateId = import.meta.env.VITE_EMAILJS_TEMPLATE_ID
  const publicKey = import.meta.env.VITE_EMAILJS_PUBLIC_KEY

  if (!serviceId || !templateId || !publicKey) {
    return openInviteEmail({ fullName, email, institutionName })
  }

  const { subject, body, link } = inviteContent({ fullName, email, institutionName })
  const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      service_id: serviceId,
      template_id: templateId,
      user_id: publicKey,
      template_params: {
        to_email: email,
        to_name: fullName,
        subject,
        message: body,
        invite_link: link,
        institution_name: institutionName ?? '',
      },
    }),
  })

  if (!response.ok) {
    const message = await response.text().catch(() => '')
    throw new Error(message || 'The email service rejected the invitation.')
  }
  return 'email'
}

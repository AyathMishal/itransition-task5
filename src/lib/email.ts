import nodemailer from 'nodemailer';

/**
 * Creates a configured Nodemailer transport from environment variables or Ethereal fallback.
 *
 * Important: Supports Gmail or any standard SMTP server via SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS.
 * Note: When SMTP credentials are omitted, automatically provisions an Ethereal test account.
 * Nota bene: Never block the registration HTTP response waiting for SMTP delivery.
 */
async function createMailTransport() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (host && user && pass) {
    return {
      transporter: nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
      }),
      from: process.env.SMTP_FROM || user,
      isEthereal: false,
    };
  }

  // Note: Fallback for environments without SMTP credentials configured.
  const testAccount = await nodemailer.createTestAccount();
  return {
    transporter: nodemailer.createTransport({
      host: testAccount.smtp.host,
      port: testAccount.smtp.port,
      secure: testAccount.smtp.secure,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    }),
    from: '"The App" <no-reply@theapp.local>',
    isEthereal: true,
  };
}

/**
 * Sends an asynchronous registration confirmation email containing a verification link.
 *
 * Important: Clicking the link transitions the user's status from "unverified" to "active"
 * (while keeping "blocked" users as "blocked").
 * Note: Errors are logged rather than thrown so async background delivery never crashes the server.
 * Nota bene: Invoked inside Next.js `after()` so the registration response returns immediately.
 */
export async function sendConfirmationEmail(params: {
  to: string;
  name: string;
  confirmUrl: string;
}): Promise<void> {
  try {
    const { transporter, from, isEthereal } = await createMailTransport();

    const info = await transporter.sendMail({
      from,
      to: params.to,
      subject: 'Confirm your email address — The App',
      text: `Hello ${params.name},\n\nPlease confirm your email address by opening the link below:\n${params.confirmUrl}\n\nThank you!`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 6px;">
          <h2 style="margin-top: 0; color: #0d6efd;">THE APP</h2>
          <p>Hello <strong>${escapeHtml(params.name)}</strong>,</p>
          <p>Thank you for registering. Please click the button below to confirm your e-mail address:</p>
          <p style="margin: 24px 0;">
            <a href="${params.confirmUrl}" style="background-color: #0d6efd; color: #ffffff; padding: 10px 20px; text-decoration: none; border-radius: 4px; display: inline-block;">
              Confirm E-mail
            </a>
          </p>
          <p style="font-size: 12px; color: #6c757d;">If the button does not work, copy and paste this link into your browser:<br/>${params.confirmUrl}</p>
        </div>
      `,
    });

    if (isEthereal) {
      const previewUrl = nodemailer.getTestMessageUrl(info);
      console.log(`[Email] Confirmation email preview URL for ${params.to}: ${previewUrl}`);
    } else {
      console.log(`[Email] Confirmation email sent to ${params.to} (messageId: ${info.messageId})`);
    }
  } catch (error) {
    console.error(`[Email] Failed to send confirmation email to ${params.to}:`, error);
  }
}

/**
 * Escapes HTML special characters in user-supplied strings for safe email rendering.
 *
 * Important: Prevents HTML injection inside confirmation email bodies.
 * Note: Replaces &, <, >, ", and ' with their corresponding HTML entities.
 * Nota bene: Keep this helper small and pure.
 */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

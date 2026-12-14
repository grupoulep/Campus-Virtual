/**
 * Server-side email sender powered by the Resend REST API (https://api.resend.com/emails).
 * Reads RESEND_API_KEY and RESEND_FROM_EMAIL exclusively from server environment variables.
 */

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const DEFAULT_FROM_EMAIL = 'Campus Virtual ULEP <onboarding@resend.dev>';
const ULEP_EMAIL_LOGO_URL =
  'https://lh3.googleusercontent.com/d/1ucK-OwfV_wIw4Ykak2FLLDXQvQlAHbvjL1eZ0TV_eek=w600';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isResendConfigured(): boolean {
  return Boolean((process.env.RESEND_API_KEY || '').trim());
}

function formatResendFailureMessage(status: number, rawMessage?: string): string {
  const msg = (rawMessage || '').trim();
  const lower = msg.toLowerCase();

  if (status === 401 || lower.includes('api key is invalid') || lower.includes('missing api key')) {
    return 'La clave RESEND_API_KEY configurada en el servidor no es válida. Genera una nueva clave en resend.com/api-keys y actualízala en Settings → Secrets.';
  }

  if (
    lower.includes('only send testing emails to your own email address') ||
    lower.includes('verify a domain')
  ) {
    return 'Resend está usando el remitente de prueba (onboarding@resend.dev), que solo permite enviar correos a tu propia dirección dueña de la cuenta en Resend. Para enviar códigos a cualquier estudiante, verifica tu dominio en resend.com/domains y configura la variable RESEND_FROM_EMAIL (ej. Campus ULEP <noreply@fundacionulep.fun>).';
  }

  if (lower.includes('domain is not verified') || lower.includes('not verified')) {
    return 'El dominio configurado en RESEND_FROM_EMAIL aún no está verificado en Resend. Complétalo en resend.com/domains o usa un remitente verificado.';
  }

  if (status === 429) {
    return 'Resend alcanzó el límite temporal de envíos. Espera unos segundos e intenta nuevamente.';
  }

  if (msg) {
    return `Resend rechazó el envío (HTTP ${status}): ${msg}`;
  }

  return `Error HTTP ${status} al enviar correo con Resend.`;
}

interface EmailShellOptions {
  preheader: string;
  eyebrow: string;
  eyebrowColor: string;
  title: string;
  bodyHtml: string;
}

function renderInstitutionalEmailShell(opts: EmailShellOptions): string {
  const year = new Date().getFullYear();
  const safePreheader = escapeHtml(opts.preheader);
  const safeEyebrow = escapeHtml(opts.eyebrow);
  const safeTitle = escapeHtml(opts.title);

  return `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
  </head>
  <body style="margin:0; padding:0; background-color:#EEF2F7; font-family:'Plus Jakarta Sans', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color:#0F172A; -webkit-font-smoothing:antialiased;">
    <div style="display:none; max-height:0; overflow:hidden; opacity:0; mso-hide:all;">
      ${safePreheader}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;
    </div>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#EEF2F7; width:100%;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="580" style="width:100%; max-width:580px; background-color:#FFFFFF; border-radius:16px; overflow:hidden; border:1px solid #DCE4F0; box-shadow:0 10px 30px rgba(15, 23, 42, 0.08);">
            <!-- Institutional Top Ribbon -->
            <tr>
              <td style="height:6px; background:linear-gradient(90deg, #0033A0 0%, #0284C7 55%, #5EB5FF 100%); background-color:#0033A0; font-size:0; line-height:0;">&nbsp;</td>
            </tr>

            <!-- Header with Official Fundación ULEP Logo -->
            <tr>
              <td align="center" style="padding:28px 32px 22px; background-color:#FFFFFF; border-bottom:1px solid #E2E8F0;">
                <img src="${ULEP_EMAIL_LOGO_URL}" alt="Fundación ULEP" width="220" style="display:block; margin:0 auto; max-width:220px; width:220px; height:auto; border:0; outline:none; text-decoration:none;" />
                <p style="margin:12px 0 0; font-size:11px; font-weight:700; letter-spacing:0.16em; text-transform:uppercase; color:#64748B;">
                  Campus Virtual &middot; Educación Continua
                </p>
              </td>
            </tr>

            <!-- Main Content -->
            <tr>
              <td style="padding:32px 34px 28px; background-color:#FFFFFF;">
                <p style="margin:0 0 8px; font-size:11px; font-weight:800; letter-spacing:0.12em; text-transform:uppercase; color:${opts.eyebrowColor};">
                  ${safeEyebrow}
                </p>
                <h1 style="margin:0 0 18px; font-size:23px; font-weight:800; line-height:1.25; letter-spacing:-0.02em; color:#0F172A;">
                  ${safeTitle}
                </h1>
                ${opts.bodyHtml}
              </td>
            </tr>

            <!-- Institutional Navy Footer -->
            <tr>
              <td style="padding:22px 32px; background-color:#0F1E46; text-align:center;">
                <p style="margin:0 0 6px; font-size:13px; font-weight:700; color:#FFFFFF; letter-spacing:0.01em;">
                  Fundación ULEP &middot; Campus Virtual
                </p>
                <p style="margin:0 0 8px; font-size:12px; line-height:1.5; color:#CBD5E1;">
                  Este es un mensaje automático de seguridad. Por favor no respondas directamente a este correo.
                </p>
                <p style="margin:0; font-size:11px; color:#94A3B8;">
                  &copy; ${year} Fundación ULEP. Todos los derechos reservados.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function renderCodeShowcaseBlock(params: {
  label: string;
  code: string;
  metaLeft: string;
  metaRight: string;
  tone?: 'blue' | 'amber' | 'emerald';
}): string {
  const isAmber = params.tone === 'amber';
  const isEmerald = params.tone === 'emerald';
  const boxBg = isAmber ? '#FFFBEB' : isEmerald ? '#ECFDF5' : '#F0F6FF';
  const boxBorder = isAmber ? '#FCD34D' : isEmerald ? '#A7F3D0' : '#BFDBFE';
  const labelColor = isAmber ? '#B45309' : isEmerald ? '#047857' : '#1D4ED8';
  const innerBorder = isAmber ? '#F59E0B' : isEmerald ? '#10B981' : '#93C5FD';
  const codeColor = isAmber ? '#92400E' : isEmerald ? '#065F46' : '#0033A0';

  return `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:22px 0; background-color:${boxBg}; border:1px solid ${boxBorder}; border-radius:14px;">
      <tr>
        <td align="center" style="padding:22px 20px 18px;">
          <p style="margin:0 0 12px; font-size:11px; font-weight:800; letter-spacing:0.14em; text-transform:uppercase; color:${labelColor};">
            ${escapeHtml(params.label)}
          </p>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto; background-color:#FFFFFF; border:1.5px solid ${innerBorder}; border-radius:10px;">
            <tr>
              <td align="center" style="padding:14px 28px;">
                <span style="font-family:'JetBrains Mono', 'Courier New', Courier, monospace; font-size:34px; font-weight:800; letter-spacing:0.32em; color:${codeColor}; padding-left:0.32em; display:inline-block;">
                  ${escapeHtml(params.code)}
                </span>
              </td>
            </tr>
          </table>
          <p style="margin:14px 0 0; font-size:12px; font-weight:600; color:#334155; line-height:1.5;">
            ${escapeHtml(params.metaLeft)} &nbsp;&middot;&nbsp; ${escapeHtml(params.metaRight)}
          </p>
        </td>
      </tr>
    </table>
  `;
}

async function sendResendEmail(payload: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: boolean; id?: string; error?: string; statusCode?: number }> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      statusCode: 503,
      error: 'RESEND_API_KEY no está configurada en las variables del servidor.',
    };
  }

  const from = (process.env.RESEND_FROM_EMAIL || '').trim() || DEFAULT_FROM_EMAIL;

  try {
    const response = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [payload.to],
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
      name?: string;
    };

    if (!response.ok) {
      return {
        ok: false,
        statusCode: response.status,
        error: formatResendFailureMessage(response.status, data.message),
      };
    }

    return { ok: true, id: data.id };
  } catch (error: unknown) {
    return {
      ok: false,
      statusCode: 502,
      error: error instanceof Error ? error.message : 'Error de red al conectar con Resend.',
    };
  }
}

export async function sendRecoveryCodeEmail(params: {
  toEmail: string;
  displayName: string;
  cedula: string;
  code: string;
  expiresMinutes: number;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const safeName = escapeHtml(params.displayName || 'Estudiante');
  const safeCedula = escapeHtml(params.cedula);

  const bodyHtml = `
    <p style="margin:0 0 14px; font-size:15px; line-height:1.65; color:#334155;">
      Hola <strong style="color:#0F172A;">${safeName}</strong>,
    </p>
    <p style="margin:0 0 16px; font-size:14px; line-height:1.65; color:#475569;">
      Recibimos una solicitud para recuperar el acceso a tu cuenta del Campus Virtual asociada a la cédula
      <strong style="font-family:'Courier New', monospace; color:#0033A0;">C.C. ${safeCedula}</strong>.
      Digita el siguiente código de verificación en la pantalla de recuperación:
    </p>

    ${renderCodeShowcaseBlock({
      label: 'Código exclusivo para recuperar contraseña',
      code: params.code,
      metaLeft: `Vigencia: ${params.expiresMinutes} minutos`,
      metaRight: 'Válido solo en ¿Olvidaste tu contraseña?',
      tone: 'amber',
    })}

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:18px 0 0; background-color:#FFFBEB; border-left:4px solid #D97706; border-radius:6px;">
      <tr>
        <td style="padding:14px 16px;">
          <p style="margin:0 0 4px; font-size:12px; font-weight:700; color:#78350F;">
            Aviso de seguridad
          </p>
          <p style="margin:0; font-size:12px; line-height:1.55; color:#92400E;">
            Este código sirve únicamente para recuperar tu contraseña (no funciona para registro nuevo) y nunca debes compartirlo. Si no solicitaste recuperar tu cuenta, ignora este mensaje.
          </p>
        </td>
      </tr>
    </table>
  `;

  const html = renderInstitutionalEmailShell({
    preheader: `Código de recuperación de contraseña Fundación ULEP: ${params.code} (válido ${params.expiresMinutes} min).`,
    eyebrow: 'Seguridad · Recuperación de contraseña',
    eyebrowColor: '#B45309',
    title: 'Código para recuperar tu contraseña',
    bodyHtml,
  });

  const text = [
    'Fundación ULEP - Campus Virtual (Seguridad)',
    `Hola ${params.displayName || 'Estudiante'} (C.C. ${params.cedula}),`,
    `Tu código exclusivo para recuperar tu contraseña es: ${params.code}`,
    `Este código es de un solo uso, vence en ${params.expiresMinutes} minutos y solo es válido en "¿Olvidaste tu contraseña?".`,
    'Si no realizaste esta solicitud, ignora este correo.',
  ].join('\n\n');

  return sendResendEmail({
    to: params.toEmail,
    subject: `Recuperar contraseña (${params.code}) · Seguridad Fundación ULEP`,
    html,
    text,
  });
}

export async function sendRecoveryVerifiedEmail(params: {
  toEmail: string;
  displayName: string;
  cedula: string;
  referenceCode: string;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const safeName = escapeHtml(params.displayName || 'Estudiante');
  const safeCedula = escapeHtml(params.cedula);
  const safeRef = escapeHtml(params.referenceCode);

  const bodyHtml = `
    <p style="margin:0 0 14px; font-size:15px; line-height:1.65; color:#334155;">
      Hola <strong style="color:#0F172A;">${safeName}</strong>,
    </p>
    <p style="margin:0 0 18px; font-size:14px; line-height:1.65; color:#475569;">
      Confirmamos que tu código de recuperación fue validado y la <strong>contraseña de tu cuenta fue actualizada correctamente</strong>. Ya puedes iniciar sesión en el Campus Virtual con tu cédula y tu nueva contraseña.
    </p>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:20px 0; background-color:#ECFDF5; border:1px solid #A7F3D0; border-radius:12px;">
      <tr>
        <td style="padding:18px 20px;">
          <p style="margin:0 0 6px; font-size:11px; font-weight:800; letter-spacing:0.12em; text-transform:uppercase; color:#047857;">
            Comprobante de cambio de contraseña
          </p>
          <p style="margin:0 0 6px; font-size:14px; color:#064E3B;">
            <strong>Referencia:</strong>
            <span style="font-family:'Courier New', monospace; font-weight:800; font-size:16px; color:#0033A0;">${safeRef}</span>
          </p>
          <p style="margin:0; font-size:13px; color:#065F46;">
            <strong>Documento verificado:</strong> C.C. ${safeCedula}
          </p>
        </td>
      </tr>
    </table>

    <p style="margin:0; font-size:13px; line-height:1.6; color:#475569;">
      Por tu seguridad, cerramos las sesiones anteriores activas. Si no reconoces este cambio, solicita un nuevo código de recuperación de inmediato.
    </p>
  `;

  const html = renderInstitutionalEmailShell({
    preheader: `Tu contraseña del Campus Virtual Fundación ULEP fue actualizada (${params.referenceCode}).`,
    eyebrow: 'Contraseña actualizada',
    eyebrowColor: '#059669',
    title: 'Tu contraseña fue restablecida',
    bodyHtml,
  });

  const text = [
    'Fundación ULEP - Campus Virtual',
    `Hola ${params.displayName || 'Estudiante'} (C.C. ${params.cedula}),`,
    `Confirmamos que tu contraseña fue actualizada correctamente. Referencia: ${params.referenceCode}.`,
    'Ya puedes iniciar sesión con tu cédula y tu nueva contraseña. Por seguridad, cerramos todas las sesiones anteriores.',
  ].join('\n\n');

  return sendResendEmail({
    to: params.toEmail,
    subject: `Contraseña actualizada (${params.referenceCode}) · Fundación ULEP`,
    html,
    text,
  });
}

export async function sendAdminRecoveryAlertEmail(params: {
  studentName: string;
  cedula: string;
  contactEmail: string;
  referenceCode: string;
}): Promise<void> {
  const adminEmail = (process.env.RECOVERY_ADMIN_EMAIL || '').trim();
  if (!adminEmail) return;

  const safeName = escapeHtml(params.studentName || 'Estudiante');
  const safeCedula = escapeHtml(params.cedula);
  const safeEmail = escapeHtml(params.contactEmail);
  const safeRef = escapeHtml(params.referenceCode);

  const bodyHtml = `
    <p style="margin:0 0 16px; font-size:14px; line-height:1.65; color:#475569;">
      Un usuario completó la verificación de identidad con su código único de 6 dígitos y requiere atención administrativa para restablecer su acceso:
    </p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 18px; background-color:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px;">
      <tr>
        <td style="padding:16px 20px; font-size:13px; line-height:1.8; color:#1E293B;">
          <div><strong>Radicado:</strong> <span style="font-family:'Courier New', monospace; font-weight:700; color:#0033A0;">${safeRef}</span></div>
          <div><strong>Usuario:</strong> ${safeName}</div>
          <div><strong>Cédula:</strong> C.C. ${safeCedula}</div>
          <div><strong>Correo verificado:</strong> ${safeEmail}</div>
        </td>
      </tr>
    </table>
    <p style="margin:0; font-size:13px; line-height:1.6; color:#475569;">
      Ingresa al panel administrativo en la sección <strong>Solicitudes de registro</strong> para gestionar y marcar esta solicitud como resuelta.
    </p>
  `;

  const html = renderInstitutionalEmailShell({
    preheader: `Nueva solicitud de recuperación verificada (${params.referenceCode}) · C.C. ${params.cedula}.`,
    eyebrow: 'Notificación administrativa',
    eyebrowColor: '#0033A0',
    title: 'Solicitud de recuperación verificada',
    bodyHtml,
  });

  await sendResendEmail({
    to: adminEmail,
    subject: `[Recuperación verificada ${params.referenceCode}] C.C. ${params.cedula}`,
    html,
    text: `Recuperación verificada (${params.referenceCode}) - Usuario: ${params.studentName} | Cédula: ${params.cedula} | Correo: ${params.contactEmail}`,
  });
}

export async function sendRegistrationVerificationCodeEmail(params: {
  toEmail: string;
  displayName: string;
  cedula: string;
  code: string;
  expiresMinutes: number;
  maxAttempts: number;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const safeName = escapeHtml(params.displayName || 'Aspirante');
  const safeCedula = escapeHtml(params.cedula);

  const bodyHtml = `
    <p style="margin:0 0 14px; font-size:15px; line-height:1.65; color:#334155;">
      ¡Bienvenido(a), <strong style="color:#0F172A;">${safeName}</strong>!
    </p>
    <p style="margin:0 0 16px; font-size:14px; line-height:1.65; color:#475569;">
      Estás a un paso de completar tu solicitud de registro estudiantil en el Campus Virtual de la Fundación ULEP
      (<strong style="font-family:'Courier New', monospace; color:#0033A0;">C.C. ${safeCedula}</strong>).
      Digita el siguiente código de 6 dígitos en el formulario para confirmar tu correo electrónico:
    </p>

    ${renderCodeShowcaseBlock({
      label: 'Código de confirmación de nuevo registro',
      code: params.code,
      metaLeft: `Máximo ${params.maxAttempts} intentos`,
      metaRight: `Vigencia: ${params.expiresMinutes} minutos`,
      tone: 'blue',
    })}

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:18px 0 0; background-color:#F8FAFC; border-left:4px solid #0033A0; border-radius:6px;">
      <tr>
        <td style="padding:14px 16px;">
          <p style="margin:0 0 4px; font-size:12px; font-weight:700; color:#0F172A;">
            ¿Qué sigue después de confirmar tu correo?
          </p>
          <p style="margin:0; font-size:12px; line-height:1.55; color:#475569;">
            Este código es exclusivo para finalizar tu nuevo registro estudiantil (no aplica para recuperación de contraseña). Al validarlo, tu solicitud pasará a revisión administrativa.
          </p>
        </td>
      </tr>
    </table>
  `;

  const html = renderInstitutionalEmailShell({
    preheader: `Confirma tu correo de nuevo registro en Fundación ULEP con el código ${params.code} (máx. ${params.maxAttempts} intentos).`,
    eyebrow: 'Verificación de nuevo registro',
    eyebrowColor: '#0033A0',
    title: 'Confirma tu correo para completar tu registro',
    bodyHtml,
  });

  const text = [
    'Fundación ULEP - Campus Virtual (Nuevo registro)',
    `Hola ${params.displayName || 'Aspirante'} (C.C. ${params.cedula}),`,
    `Tu código de 6 dígitos para confirmar tu correo y completar tu nuevo registro es: ${params.code}`,
    `Tienes máximo ${params.maxAttempts} intentos. El código vence en ${params.expiresMinutes} minutos y solo es válido para completar el registro.`,
    'Si no iniciaste este registro, ignora este mensaje.',
  ].join('\n\n');

  return sendResendEmail({
    to: params.toEmail,
    subject: `Verifica tu correo (${params.code}) · Nuevo registro Fundación ULEP`,
    html,
    text,
  });
}

export interface ResendDomainSummary {
  name: string;
  status: string;
  region: string;
}

export interface ResendRecentEmailSummary {
  id: string;
  from: string;
  to: string[];
  subject: string;
  lastEvent: string;
  createdAt: string;
}

export interface ResendDiagnosticsResult {
  configured: boolean;
  fromEmail: string;
  usingSandboxSender: boolean;
  keyScope: 'full' | 'sending_only' | 'invalid' | 'missing';
  domains: ResendDomainSummary[];
  recentEmails: ResendRecentEmailSummary[];
  warning?: string;
}

export async function getResendDiagnostics(): Promise<ResendDiagnosticsResult> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const fromEmail = (process.env.RESEND_FROM_EMAIL || '').trim() || DEFAULT_FROM_EMAIL;
  const usingSandboxSender = fromEmail.toLowerCase().includes('onboarding@resend.dev');

  if (!apiKey) {
    return {
      configured: false,
      fromEmail,
      usingSandboxSender,
      keyScope: 'missing',
      domains: [],
      recentEmails: [],
      warning: 'Falta configurar RESEND_API_KEY en Settings → Secrets.',
    };
  }

  try {
    const [domainsRes, emailsRes] = await Promise.all([
      fetch('https://api.resend.com/domains', {
        headers: { Authorization: `Bearer ${apiKey}` },
      }),
      fetch('https://api.resend.com/emails?limit=5', {
        headers: { Authorization: `Bearer ${apiKey}` },
      }),
    ]);

    const domainsPayload = (await domainsRes.json().catch(() => ({}))) as {
      data?: Array<{ name?: string; status?: string; region?: string }>;
      message?: string;
    };
    const emailsPayload = (await emailsRes.json().catch(() => ({}))) as {
      data?: Array<{
        id?: string;
        from?: string;
        to?: string[];
        subject?: string;
        last_event?: string;
        created_at?: string;
      }>;
      message?: string;
    };

    const msg = `${domainsPayload.message ?? ''} ${emailsPayload.message ?? ''}`.toLowerCase();
    if (msg.includes('restricted to only send emails')) {
      return {
        configured: true,
        fromEmail,
        usingSandboxSender,
        keyScope: 'sending_only',
        domains: [],
        recentEmails: [],
        warning: usingSandboxSender
          ? 'Clave en modo solo envío usando onboarding@resend.dev (solo entrega a tu correo dueño de la cuenta Resend hasta configurar RESEND_FROM_EMAIL con dominio verificado).'
          : undefined,
      };
    }

    if (domainsRes.status === 401 || emailsRes.status === 401) {
      return {
        configured: true,
        fromEmail,
        usingSandboxSender,
        keyScope: 'invalid',
        domains: [],
        recentEmails: [],
        warning: 'La clave RESEND_API_KEY fue rechazada por Resend (HTTP 401). Actualízala en Settings → Secrets.',
      };
    }

    const domains: ResendDomainSummary[] = Array.isArray(domainsPayload.data)
      ? domainsPayload.data.map((d) => ({
          name: String(d.name ?? ''),
          status: String(d.status ?? 'unknown'),
          region: String(d.region ?? ''),
        }))
      : [];

    const recentEmails: ResendRecentEmailSummary[] = Array.isArray(emailsPayload.data)
      ? emailsPayload.data.slice(0, 5).map((e) => ({
          id: String(e.id ?? ''),
          from: String(e.from ?? ''),
          to: Array.isArray(e.to) ? e.to.map(String) : [],
          subject: String(e.subject ?? ''),
          lastEvent: String(e.last_event ?? 'sent'),
          createdAt: String(e.created_at ?? ''),
        }))
      : [];

    let warning: string | undefined;
    if (usingSandboxSender) {
      warning =
        'Remitente actual: onboarding@resend.dev (modo prueba). Resend solo entrega correos a la dirección dueña de tu cuenta hasta que configures RESEND_FROM_EMAIL con un dominio verificado.';
    } else if (domains.length > 0 && !domains.some((d) => d.status === 'verified')) {
      warning =
        'Tienes dominios en Resend, pero ninguno aparece en estado "verified". Verifica los registros DNS (SPF/DKIM) en resend.com/domains.';
    }

    return {
      configured: true,
      fromEmail,
      usingSandboxSender,
      keyScope: 'full',
      domains,
      recentEmails,
      warning,
    };
  } catch (error: unknown) {
    return {
      configured: true,
      fromEmail,
      usingSandboxSender,
      keyScope: 'invalid',
      domains: [],
      recentEmails: [],
      warning:
        error instanceof Error ? error.message : 'No fue posible consultar el estado en Resend.',
    };
  }
}

export async function sendResendTestEmail(params: {
  toEmail: string;
  requestedByName: string;
}): Promise<{ ok: boolean; id?: string; fromEmail: string; error?: string }> {
  const fromEmail = (process.env.RESEND_FROM_EMAIL || '').trim() || DEFAULT_FROM_EMAIL;
  const safeName = escapeHtml(params.requestedByName || 'Administrador');
  const nowStr = new Date().toLocaleString('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const bodyHtml = `
    <p style="margin:0 0 14px; font-size:15px; line-height:1.65; color:#334155;">
      Hola <strong style="color:#0F172A;">${safeName}</strong>,
    </p>
    <p style="margin:0 0 16px; font-size:14px; line-height:1.65; color:#475569;">
      Este es un correo de diagnóstico enviado desde el panel administrativo del Campus Virtual de la Fundación ULEP el <strong>${escapeHtml(nowStr)}</strong>. Si estás viendo este mensaje, la entrega de correos mediante Resend funciona correctamente.
    </p>
  `;

  const html = renderInstitutionalEmailShell({
    preheader: 'Correo de prueba enviado correctamente desde el Campus Virtual Fundación ULEP.',
    eyebrow: 'Prueba de entrega · Resend',
    eyebrowColor: '#059669',
    title: 'Conexión de correo verificada',
    bodyHtml,
  });

  const result = await sendResendEmail({
    to: params.toEmail,
    subject: 'Prueba de correo · Campus Virtual Fundación ULEP',
    html,
    text: `Prueba de entrega de Resend desde Campus Virtual Fundación ULEP (${nowStr}).`,
  });

  return { ...result, fromEmail };
}

export async function sendLoginCodeEmail(params: {
  toEmail: string;
  displayName: string;
  cedula: string;
  code: string;
  expiresMinutes: number;
  maxAttempts: number;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const safeName = escapeHtml(params.displayName || 'Usuario');
  const safeCedula = escapeHtml(params.cedula);

  const bodyHtml = `
    <p style="margin:0 0 14px; font-size:15px; line-height:1.65; color:#334155;">
      Hola <strong style="color:#0F172A;">${safeName}</strong>,
    </p>
    <p style="margin:0 0 18px; font-size:14px; line-height:1.65; color:#475569;">
      Recibimos una solicitud de <strong>inicio de sesión sin contraseña</strong> para tu cuenta en el Campus Virtual de la Fundación ULEP asociada a la cédula <strong style="font-family:'JetBrains Mono', monospace; color:#0F172A;">${safeCedula}</strong>.
    </p>

    ${renderCodeShowcaseBlock({
      label: 'Código de inicio de sesión',
      code: params.code,
      metaLeft: `Válido por ${params.expiresMinutes} minutos`,
      metaRight: `Máximo ${params.maxAttempts} intentos`,
      tone: 'emerald',
    })}

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:18px 0 0; background-color:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px;">
      <tr>
        <td style="padding:14px 16px;">
          <p style="margin:0; font-size:12px; line-height:1.6; color:#475569;">
            <strong style="color:#0F172A;">Aviso de seguridad:</strong> Este código es de un solo uso y exclusivo para iniciar sesión. Nunca compartas este código con nadie. Si no solicitaste entrar al Campus Virtual, puedes ignorar este mensaje de forma segura.
          </p>
        </td>
      </tr>
    </table>
  `;

  const html = renderInstitutionalEmailShell({
    preheader: `Tu código de inicio de sesión para el Campus Virtual Fundación ULEP es ${params.code}.`,
    eyebrow: 'Acceso al Campus · Código de un solo uso',
    eyebrowColor: '#047857',
    title: 'Tu código para iniciar sesión',
    bodyHtml,
  });

  const text = [
    `Hola ${params.displayName || 'Usuario'},`,
    '',
    `Tu código único de inicio de sesión para el Campus Virtual de la Fundación ULEP (Cédula ${params.cedula}) es: ${params.code}`,
    '',
    `Este código vence en ${params.expiresMinutes} minutos, tiene máximo ${params.maxAttempts} intentos y es de un solo uso.`,
    'Si no solicitaste iniciar sesión, ignora este correo.',
  ].join('\n');

  return sendResendEmail({
    to: params.toEmail,
    subject: `${params.code} · Código de inicio de sesión · Campus Virtual ULEP`,
    html,
    text,
  });
}



// Cloudflare Pages Function — handles POSTs from /start/ form.
// Binds:
//   - DB              : D1 database (binding name "DB")
//   - RESEND_API_KEY  : secret (Resend API key)
//   - NOTIFY_EMAIL    : env var (where notifications go; usually info@ilios-llc.com)
//   - FROM_EMAIL      : env var (verified sender, e.g. "Ilios <info@ilios-llc.com>")

// Local type stubs — declared inline so this file has no external type deps
// (avoids needing @cloudflare/workers-types in the project). The Cloudflare
// runtime provides the actual implementations at function execution time.
interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  run(): Promise<unknown>;
}
interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface Env {
  DB: D1Database;
  RESEND_API_KEY: string;
  NOTIFY_EMAIL: string;
  FROM_EMAIL: string;
}

interface PagesFunctionContext {
  request: Request;
  env: Env;
}

interface Submission {
  project_type: string;
  state: string;
  county: string;
  description: string;
  budget: string;
  timeline: string;
  primary_constraint: string;
  prior_convos: string;
  name: string;
  email: string;
  phone: string;
}

const REQUIRED_FIELDS: (keyof Submission)[] = [
  'project_type',
  'state',
  'budget',
  'timeline',
  'primary_constraint',
  'prior_convos',
  'name',
  'email',
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function htmlEscape(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function errorPage(message: string): Response {
  const body = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><title>Submission error — Ilios</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  body{font-family:Georgia,serif;background:#f7f3ec;color:#14110f;max-width:38rem;margin:4rem auto;padding:0 1.5rem;line-height:1.6}
  h1{font-size:1.5rem}
  a{color:#3a5578}
</style>
</head><body>
<h1>We couldn't process that submission.</h1>
<p>${htmlEscape(message)}</p>
<p><a href="/start/">Back to the form</a></p>
</body></html>`;
  return new Response(body, { status: 400, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

async function sendEmail(env: Env, to: string, subject: string, text: string): Promise<void> {
  // Resend API. Free tier: 100/day, 3000/month. Plenty for early-stage intake.
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'authorization': `Bearer ${env.RESEND_API_KEY}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from: env.FROM_EMAIL,
      to: [to],
      subject,
      text,
    }),
  });
  if (!res.ok) {
    // Don't block the user on email failure — log and continue.
    const body = await res.text();
    console.error('Resend send failed', res.status, body);
  }
}

export const onRequestPost = async ({ request, env }: PagesFunctionContext): Promise<Response> => {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return errorPage('We could not read your submission. Please go back and try again.');
  }

  // Honeypot — silently drop bot submissions.
  if ((form.get('company_url') as string | null)?.trim()) {
    return Response.redirect(new URL('/thanks/', request.url).toString(), 303);
  }

  const data: Submission = {
    project_type: (form.get('project_type') as string | null)?.trim() ?? '',
    state: (form.get('state') as string | null)?.trim() ?? '',
    county: (form.get('county') as string | null)?.trim() ?? '',
    description: (form.get('description') as string | null)?.trim() ?? '',
    budget: (form.get('budget') as string | null)?.trim() ?? '',
    timeline: (form.get('timeline') as string | null)?.trim() ?? '',
    primary_constraint: (form.get('primary_constraint') as string | null)?.trim() ?? '',
    prior_convos: (form.get('prior_convos') as string | null)?.trim() ?? '',
    name: (form.get('name') as string | null)?.trim() ?? '',
    email: (form.get('email') as string | null)?.trim() ?? '',
    phone: (form.get('phone') as string | null)?.trim() ?? '',
  };

  for (const f of REQUIRED_FIELDS) {
    if (!data[f]) return errorPage(`Missing required field: ${f.replace(/_/g, ' ')}.`);
  }
  if (!EMAIL_RE.test(data.email)) return errorPage('That email address looks invalid.');
  if (data.description.length > 4000) return errorPage('Description is too long. Please trim to under 4000 characters.');

  // Store in D1.
  try {
    await env.DB.prepare(
      `INSERT INTO submissions
       (created_at, project_type, state, county, description, budget, timeline, primary_constraint, prior_convos, name, email, phone, user_agent, ip)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        new Date().toISOString(),
        data.project_type,
        data.state,
        data.county,
        data.description,
        data.budget,
        data.timeline,
        data.primary_constraint,
        data.prior_convos,
        data.name,
        data.email,
        data.phone,
        request.headers.get('user-agent') ?? '',
        request.headers.get('cf-connecting-ip') ?? ''
      )
      .run();
  } catch (e) {
    console.error('D1 insert failed', e);
    return errorPage('A server error occurred saving your submission. Please email info@ilios-llc.com directly.');
  }

  // Notification to Ilios desk.
  const notifyBody = `New Ilios project intake.

Name:     ${data.name}
Email:    ${data.email}
Phone:    ${data.phone || '—'}

Project:  ${data.project_type}
Location: ${data.county ? data.county + ', ' : ''}${data.state}
Budget:   ${data.budget}
Timeline: ${data.timeline}
Constraint: ${data.primary_constraint}
Prior conversations: ${data.prior_convos}

Description:
${data.description || '(none)'}

—
Submitted ${new Date().toISOString()}
`;

  // Auto-confirmation to submitter.
  const confirmBody = `Hi ${data.name.split(' ')[0] || 'there'},

Thanks for the project inquiry. We've received the detail and someone at Ilios will be in touch within a few business days.

For reference, what you sent:

  Project:   ${data.project_type}
  Location:  ${data.county ? data.county + ', ' : ''}${data.state}
  Budget:    ${data.budget}
  Timeline:  ${data.timeline}

If anything changes in the meantime, reply to this email and we'll have it.

— Ilios, LLC
https://ilios-llc.com
`;

  // Run both sends in parallel; don't block on failures.
  await Promise.allSettled([
    sendEmail(env, env.NOTIFY_EMAIL, `[Intake] ${data.name} — ${data.project_type} — ${data.state}`, notifyBody),
    sendEmail(env, data.email, 'We received your project inquiry — Ilios', confirmBody),
  ]);

  // 303 See Other ensures the browser does a GET on /thanks/ (no form re-submit on refresh).
  return Response.redirect(new URL('/thanks/', request.url).toString(), 303);
};

// Reject non-POST methods cleanly. Pages routes by export name, so anything other than POST
// hits this fallback.
export const onRequest = async (): Promise<Response> =>
  new Response('Method not allowed', { status: 405, headers: { allow: 'POST' } });

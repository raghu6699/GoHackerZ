/**
 * Pluggable transactional email.
 * Providers supported:
 * 1. Resend (when RESEND_API_KEY is set) with auto-fallback to onboarding@resend.dev
 * 2. Nodemailer / SMTP (when SMTP_HOST or GMAIL_USER is set)
 * 3. Local Console Inspector (when keys are unset)
 */

import { escapeHtml } from "@/lib/content";
import { SITE_URL } from "@/lib/site";

// Replies to any email we send go to the real inbox; the From address is send-only.
const REPLY_TO = "hi@loratechsolutions.com";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
}

export interface SendResult {
  delivered: boolean;
  provider: "resend" | "smtp" | "console";
  emailId?: string;
  error?: string;
  rawResponse?: unknown;
}

function getFormattedMailFrom(): string {
  const raw = (process.env.MAIL_FROM ?? "").trim();
  if (!raw) return "RepoRally <onboarding@resend.dev>";
  if (raw.includes("<") && !raw.endsWith(">")) {
    return `${raw}>`;
  }
  return raw;
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function sendEmail(msg: EmailMessage): Promise<SendResult> {
  const resendKey = process.env.RESEND_API_KEY;
  const smtpHost = process.env.SMTP_HOST;
  const gmailUser = process.env.GMAIL_USER;

  // ── 1. Resend Provider ──────────────────────────────────────────
  if (resendKey) {
    try {
      let from = getFormattedMailFrom();
      const text = stripHtmlToText(msg.html);

      let res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: msg.to,
          subject: msg.subject,
          html: msg.html,
          text,
          reply_to: REPLY_TO,
        }),
      });

      let data = await res.json().catch(() => null);

      // If domain was not verified, automatically retry with onboarding@resend.dev
      if (!res.ok && data?.message?.toLowerCase()?.includes("domain")) {
        console.warn("[Mailer] Custom domain unverified. Retrying via onboarding@resend.dev...");
        from = "RepoRally <onboarding@resend.dev>";
        res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from,
            to: msg.to,
            subject: msg.subject,
            html: msg.html,
            text,
            reply_to: REPLY_TO,
          }),
        });
        data = await res.json().catch(() => null);
      }

      if (!res.ok) {
        console.error("[Mailer] Resend API error:", data);
        return {
          delivered: false,
          provider: "resend",
          error: JSON.stringify(data || {}),
          rawResponse: data,
        };
      }

      console.info(`[Mailer] Email sent successfully to ${msg.to} via Resend (ID: ${data?.id})`);
      return { delivered: true, provider: "resend", emailId: data?.id, rawResponse: data };
    } catch (e) {
      console.error("[Mailer] Resend network error:", e);
      return {
        delivered: false,
        provider: "resend",
        error: e instanceof Error ? e.message : "unknown",
      };
    }
  }

  // ── 2. SMTP / Nodemailer Provider ───────────────────────────────
  if (smtpHost || gmailUser) {
    try {
      const nodemailer = await import("nodemailer");
      const transporter = nodemailer.createTransport(
        gmailUser
          ? {
              service: "gmail",
              auth: {
                user: gmailUser,
                pass: process.env.GMAIL_APP_PASSWORD || process.env.GMAIL_PASS,
              },
            }
          : {
              host: smtpHost,
              port: Number(process.env.SMTP_PORT || 587),
              secure: process.env.SMTP_SECURE === "true",
              auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS,
              },
            }
      );

      const info = await transporter.sendMail({
        from: getFormattedMailFrom(),
        to: msg.to,
        subject: msg.subject,
        html: msg.html,
        text: stripHtmlToText(msg.html),
        replyTo: REPLY_TO,
      });

      console.info(`[Mailer] Email sent successfully to ${msg.to} via SMTP (ID: ${info.messageId})`);
      return { delivered: true, provider: "smtp", emailId: info.messageId };
    } catch (smtpErr) {
      console.error("[Mailer] SMTP send error:", smtpErr);
      return {
        delivered: false,
        provider: "smtp",
        error: smtpErr instanceof Error ? smtpErr.message : "unknown",
      };
    }
  }

  // ── 3. Local Development Fallback (Console Transport) ───────────
  console.info(
    `\n═══════════════════════════════════════════════════════════════\n` +
      `📨 [LOCAL DEV EMAIL DISPATCHED] (No RESEND_API_KEY configured)\n` +
      `───────────────────────────────────────────────────────────────\n` +
      `To:      ${msg.to}\n` +
      `Subject: ${msg.subject}\n` +
      `Note:    To receive real emails in your inbox, set RESEND_API_KEY\n` +
      `         or SMTP_HOST/GMAIL_USER in .env.local\n` +
      `═══════════════════════════════════════════════════════════════\n`
  );
  return { delivered: false, provider: "console" };
}

// ── Templates ─────────────────────────────────────────────────

const shell = (title: string, body: string) => `
  <div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px">
    <div style="font-size:13px;font-weight:700;letter-spacing:.08em;color:#7c5cff">REPORALLY</div>
    <h1 style="font-size:22px;margin:12px 0">${title}</h1>
    ${body}
    <p style="color:#8b84ad;font-size:12px;margin-top:28px">You're receiving this because someone subscribed this address at reporally.com.</p>
  </div>`;

export function confirmEmail(to: string, token: string): EmailMessage {
  const site = SITE_URL;
  const url = `${site}/api/newsletter/confirm?token=${encodeURIComponent(token)}`;
  return {
    to,
    subject: "Confirm your RepoRally subscription",
    html: shell(
      "One click and you're in",
      `<p>Confirm your subscription to get the best engineering blogs, teardowns and post-mortems.</p>
       <p><a href="${url}" style="display:inline-block;background:#7c5cff;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:700">Confirm subscription</a></p>
       <p style="font-size:12px;color:#8b84ad">Or paste this link: ${url}</p>`
    ),
  };
}

export function welcomeEmail(to: string): EmailMessage {
  const site = SITE_URL;
  return {
    to,
    subject: "You're in — welcome to RepoRally",
    html: shell(
      "Welcome aboard ⚡",
      `<p>You'll get new blogs on engineering, systems and building software — no fluff, no growth-hack listicles.</p>
       <p><a href="${site}" style="color:#7c5cff;font-weight:700">Read the latest →</a></p>`
    ),
  };
}

export function articleApprovedEmail(to: string, title: string, slug: string): EmailMessage {
  const site = SITE_URL;
  const url = `${site}/article/${slug}`;
  return {
    to,
    subject: `Your article "${title}" is live on RepoRally!`,
    html: shell(
      "Your article is published! 🎉",
      `<p>Great news! Your submission <strong>"${title}"</strong> has been reviewed and published to RepoRally.</p>
       <p><a href="${url}" style="display:inline-block;background:#7c5cff;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:700">View live article →</a></p>`
    ),
  };
}

export function articleRejectedEmail(to: string, title: string, feedback: string): EmailMessage {
  return {
    to,
    subject: `Editorial update on "${title}"`,
    html: shell(
      "Editorial review notes",
      `<p>Thank you for submitting <strong>"${escapeHtml(title)}"</strong> to RepoRally.</p>
       <p>Our editorial team reviewed your post and has suggested some updates before it can be published:</p>
       <blockquote style="border-left:4px solid #ff7b9c;padding-left:12px;margin:16px 0;color:#333;background:#fff5f7;padding-top:8px;padding-bottom:8px">
         ${escapeHtml(feedback)}
       </blockquote>
       <p>You can update your draft anytime in your writer workspace and resubmit for review.</p>`
    ),
  };
}

export function passwordResetEmail(to: string, resetUrl: string): EmailMessage {
  return {
    to,
    subject: "Reset your RepoRally password",
    html: shell(
      "Reset your password",
      `<p>We received a request to reset your RepoRally password. Click the button below to set a new password:</p>
       <p><a href="${resetUrl}" style="display:inline-block;background:#7c5cff;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:700">Reset Password</a></p>
       <p style="font-size:12px;color:#8b84ad;margin-top:16px">Or paste this link into your browser: ${resetUrl}</p>
       <p style="font-size:12px;color:#8b84ad">If you didn't request a password reset, you can safely ignore this email.</p>`
    ),
  };
}

export function accountConfirmationEmail(to: string, confirmUrl: string): EmailMessage {
  return {
    to,
    subject: "Confirm your RepoRally account",
    html: shell(
      "Confirm your account ⚡",
      `<p>Welcome to RepoRally! Click the button below to confirm your email and activate your account:</p>
       <p><a href="${confirmUrl}" style="display:inline-block;background:#7c5cff;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:700">Confirm & Activate Account →</a></p>
       <p style="font-size:12px;color:#8b84ad;margin-top:16px">Or copy and paste this link into your browser:<br/>${confirmUrl}</p>`
    ),
  };
}

export function builderPassportEmail(params: {
  to: string;
  name: string;
  ticketNumber: string;
  roleTitle: string;
  teamName?: string;
  teamCode?: string;
  hackathonSlug: string;
  hackathonTitle: string;
}): EmailMessage {
  const site = SITE_URL;
  const passUrl = `${site}/hackathons/${params.hackathonSlug}/pass/${params.ticketNumber}`;
  const submitUrl = `${site}/hackathons/${params.hackathonSlug}/submit?ticket=${params.ticketNumber}`;
  const qrApiUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
    passUrl
  )}`;

  const body = `
    <div style="background-color:#0A071B;border:2px solid #7c5cff;border-radius:20px;padding:24px;color:#ffffff;margin:20px 0;box-shadow:0 10px 25px rgba(0,0,0,0.5);">
      <div style="border-bottom:1px solid rgba(255,255,255,0.15);padding-bottom:12px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;">
        <span style="font-family:monospace;font-size:11px;font-weight:700;letter-spacing:1px;color:#C6FF3D;text-transform:uppercase;">OFFICIAL BUILDER CREDENTIAL</span>
        <span style="font-family:monospace;font-size:14px;font-weight:900;color:#C6FF3D;background:#1A1440;padding:2px 8px;border-radius:4px;border:1px solid rgba(198,255,61,0.4);">#${params.ticketNumber}</span>
      </div>

      <h2 style="font-size:24px;margin:0 0 4px 0;color:#ffffff;font-weight:800;">${params.name}</h2>
      <p style="font-family:monospace;font-size:13px;color:#D4CEF5;margin:0 0 16px 0;">// ${params.roleTitle}</p>

      <table style="width:100%;margin-bottom:16px;border-collapse:collapse;">
        <tr>
          <td style="padding:6px 0;color:#8B84AD;font-size:12px;font-family:monospace;">ALLIANCE / TEAM:</td>
          <td style="padding:6px 0;color:#ffffff;font-size:13px;font-weight:700;text-align:right;">${params.teamName || "Solo Competitor"}</td>
        </tr>
        ${
          params.teamCode
            ? `
        <tr>
          <td style="padding:6px 0;color:#8B84AD;font-size:12px;font-family:monospace;">INVITE CODE:</td>
          <td style="padding:6px 0;color:#C6FF3D;font-size:13px;font-weight:700;font-family:monospace;text-align:right;">${params.teamCode}</td>
        </tr>`
            : ""
        }
        <tr>
          <td style="padding:6px 0;color:#8B84AD;font-size:12px;font-family:monospace;">EVENT:</td>
          <td style="padding:6px 0;color:#ffffff;font-size:13px;font-weight:700;text-align:right;">${params.hackathonTitle}</td>
        </tr>
      </table>

      <div style="text-align:center;padding:16px 0;background:#130E29;border-radius:14px;border:1px solid rgba(255,255,255,0.1);margin-bottom:20px;">
        <img src="${qrApiUrl}" alt="Passport QR Code" style="width:140px;height:140px;border-radius:8px;border:3px solid #C6FF3D;" />
        <div style="font-family:monospace;font-size:10px;color:#D4CEF5;margin-top:8px;letter-spacing:1px;">SCAN TO OPEN PASSPORT ON ANY DEVICE</div>
      </div>

      <div style="text-align:center;">
        <a href="${passUrl}" style="display:inline-block;background:#C6FF3D;color:#0A071B;padding:14px 28px;border-radius:12px;text-decoration:none;font-weight:900;font-size:14px;font-family:monospace;letter-spacing:0.5px;">VIEW 3D BUILDER PASSPORT →</a>
      </div>
    </div>

    <div style="margin-top:24px;font-size:13px;line-height:1.6;color:#555;">
      <h3 style="font-size:16px;color:#110D28;margin-bottom:8px;">Next Steps for the Shipathon:</h3>
      <ul style="padding-left:20px;margin:0 0 16px 0;">
        <li><strong>Share on X / Socials:</strong> Flex your holographic passport to recruit teammates and show you're competing.</li>
        <li><strong>Form your Squad:</strong> If building with a team, share your invite code <code>${params.teamCode || params.ticketNumber}</code>.</li>
        <li><strong>Build & Ship:</strong> Submissions are 100% lightweight link-based (<a href="${submitUrl}" style="color:#7c5cff;font-weight:700;">Submit Project Link</a>).</li>
      </ul>
      <p style="font-size:12px;color:#8B84AD;">Have questions or need help? Join our official community or reply directly to this email.</p>
    </div>
  `;

  return {
    to: params.to,
    subject: `⚡ Your Builder Passport: #${params.ticketNumber} — ${params.hackathonTitle}`,
    html: shell(`Welcome to the Arena, ${params.name}! 🚀`, body),
  };
}

/**
 * 4. Admin Alert: New Hackathon Host Proposal Submitted
 */
export function hostProposalAdminNotificationEmail(proposal: {
  refNumber: string;
  orgName: string;
  contactName: string;
  contactEmail: string;
  contactHandle?: string;
  hackathonTitle: string;
  eventFormat?: string;
  targetDates?: string;
  expectedParticipants?: string;
  estimatedPrizePool?: string;
  tracksAndGoals?: string;
  agenda?: string;
  specialRequirements?: string;
  adminEmail: string;
}): EmailMessage {
  const body = `
    <div style="background-color:#0A071B;border:2px solid #C6FF3D;border-radius:20px;padding:24px;color:#ffffff;margin:20px 0;box-shadow:0 10px 25px rgba(0,0,0,0.5);">
      <div style="border-bottom:1px solid rgba(255,255,255,0.15);padding-bottom:12px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;">
        <span style="font-family:monospace;font-size:11px;font-weight:700;letter-spacing:1px;color:#C6FF3D;text-transform:uppercase;">⚡ NEW HOST APPLICATION</span>
        <span style="font-family:monospace;font-size:13px;font-weight:900;color:#C6FF3D;background:#1A1440;padding:2px 8px;border-radius:4px;border:1px solid rgba(198,255,61,0.4);">${proposal.refNumber}</span>
      </div>

      <h2 style="font-size:22px;margin:0 0 4px 0;color:#ffffff;font-weight:800;">${proposal.hackathonTitle}</h2>
      <p style="font-family:monospace;font-size:13px;color:#D4CEF5;margin:0 0 16px 0;">Organizer: <strong>${proposal.orgName}</strong></p>

      <table style="width:100%;margin-bottom:16px;border-collapse:collapse;font-size:13px;">
        <tr style="border-bottom:1px solid rgba(255,255,255,0.08);">
          <td style="padding:8px 0;color:#8B84AD;font-family:monospace;width:38%;">CONTACT PERSON:</td>
          <td style="padding:8px 0;color:#ffffff;font-weight:700;text-align:right;">${proposal.contactName}</td>
        </tr>
        <tr style="border-bottom:1px solid rgba(255,255,255,0.08);">
          <td style="padding:8px 0;color:#8B84AD;font-family:monospace;">EMAIL:</td>
          <td style="padding:8px 0;color:#C6FF3D;font-weight:700;text-align:right;"><a href="mailto:${proposal.contactEmail}" style="color:#C6FF3D;text-decoration:none;">${proposal.contactEmail}</a></td>
        </tr>
        ${
          proposal.contactHandle
            ? `
        <tr style="border-bottom:1px solid rgba(255,255,255,0.08);">
          <td style="padding:8px 0;color:#8B84AD;font-family:monospace;">HANDLE / PHONE:</td>
          <td style="padding:8px 0;color:#ffffff;font-weight:700;text-align:right;">${proposal.contactHandle}</td>
        </tr>`
            : ""
        }
        ${
          proposal.eventFormat
            ? `
        <tr style="border-bottom:1px solid rgba(255,255,255,0.08);">
          <td style="padding:8px 0;color:#8B84AD;font-family:monospace;">EVENT FORMAT:</td>
          <td style="padding:8px 0;color:#ffffff;font-weight:700;text-align:right;">⚡ ${proposal.eventFormat}</td>
        </tr>`
            : ""
        }
        <tr style="border-bottom:1px solid rgba(255,255,255,0.08);">
          <td style="padding:8px 0;color:#8B84AD;font-family:monospace;">EXPECTED DATES:</td>
          <td style="padding:8px 0;color:#ffffff;font-weight:700;text-align:right;">${proposal.targetDates || "Flexible / TBD"}</td>
        </tr>
        <tr style="border-bottom:1px solid rgba(255,255,255,0.08);">
          <td style="padding:8px 0;color:#8B84AD;font-family:monospace;">BUILDER CAPACITY:</td>
          <td style="padding:8px 0;color:#ffffff;font-weight:700;text-align:right;">👥 ${proposal.expectedParticipants || "100-300"}</td>
        </tr>
        <tr style="border-bottom:1px solid rgba(255,255,255,0.08);">
          <td style="padding:8px 0;color:#8B84AD;font-family:monospace;">PRIZE POOL / BUDGET:</td>
          <td style="padding:8px 0;color:#C6FF3D;font-weight:700;text-align:right;">💰 ${proposal.estimatedPrizePool || "TBD"}</td>
        </tr>
      </table>

      ${
        proposal.tracksAndGoals
          ? `
      <div style="background:#130E29;border-radius:12px;padding:14px;border:1px solid rgba(255,255,255,0.1);margin-bottom:16px;">
        <div style="font-family:monospace;font-size:11px;color:#8B84AD;text-transform:uppercase;margin-bottom:6px;">PROPOSED TRACKS & THEMES:</div>
        <p style="font-size:13px;color:#ded8ff;margin:0;line-height:1.5;">${proposal.tracksAndGoals}</p>
      </div>`
          : ""
      }

      ${
        proposal.agenda
          ? `
      <div style="background:#130E29;border-radius:12px;padding:14px;border:1px solid rgba(255,255,255,0.1);margin-bottom:16px;">
        <div style="font-family:monospace;font-size:11px;color:#8B84AD;text-transform:uppercase;margin-bottom:6px;">PROPOSED AGENDA & TIMELINE:</div>
        <pre style="font-family:inherit;font-size:13px;color:#ded8ff;margin:0;line-height:1.5;white-space:pre-wrap;">${proposal.agenda}</pre>
      </div>`
          : ""
      }

      ${
        proposal.specialRequirements
          ? `
      <div style="background:#130E29;border-radius:12px;padding:14px;border:1px solid rgba(255,255,255,0.1);margin-bottom:16px;">
        <div style="font-family:monospace;font-size:11px;color:#8B84AD;text-transform:uppercase;margin-bottom:6px;">ADDITIONAL NOTES:</div>
        <p style="font-size:13px;color:#ded8ff;margin:0;line-height:1.5;">${proposal.specialRequirements}</p>
      </div>`
          : ""
      }

      <div style="text-align:center;padding-top:8px;">
        <a href="mailto:${proposal.contactEmail}?subject=Re:%20RepoRally%20Hackathon%20Partnership%20-%20${encodeURIComponent(
    proposal.hackathonTitle
  )}" style="display:inline-block;background:#C6FF3D;color:#0A071B;padding:12px 24px;border-radius:10px;text-decoration:none;font-weight:900;font-size:13px;font-family:monospace;">REPLY TO ORGANIZER →</a>
      </div>
    </div>
  `;

  return {
    to: proposal.adminEmail,
    subject: `🔥 New Hackathon Host Proposal: "${proposal.hackathonTitle}" (${proposal.orgName}) [Ref: ${proposal.refNumber}]`,
    html: shell(`New Hackathon Host Proposal Received! 🚀`, body),
  };
}

/**
 * 5. Applicant Receipt: Confirmation for Hackathon Proposal
 */
export function hostProposalReceiptEmail(proposal: {
  refNumber: string;
  orgName: string;
  contactName: string;
  contactEmail: string;
  hackathonTitle: string;
}): EmailMessage {
  const body = `
    <div style="background-color:#0A071B;border:2px solid #7c5cff;border-radius:20px;padding:24px;color:#ffffff;margin:20px 0;box-shadow:0 10px 25px rgba(0,0,0,0.5);">
      <div style="border-bottom:1px solid rgba(255,255,255,0.15);padding-bottom:12px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;">
        <span style="font-family:monospace;font-size:11px;font-weight:700;letter-spacing:1px;color:#C6FF3D;text-transform:uppercase;">APPLICATION RECEIVED</span>
        <span style="font-family:monospace;font-size:13px;font-weight:900;color:#C6FF3D;background:#1A1440;padding:2px 8px;border-radius:4px;border:1px solid rgba(198,255,61,0.4);">${proposal.refNumber}</span>
      </div>

      <h2 style="font-size:22px;margin:0 0 6px 0;color:#ffffff;font-weight:800;">Hi ${proposal.contactName},</h2>
      <p style="font-size:14px;color:#D4CEF5;line-height:1.6;margin:0 0 16px 0;">
        Thank you for submitting your proposal to host <strong>${proposal.hackathonTitle}</strong> on RepoRally! We have received your application and our events team is reviewing the details.
      </p>

      <div style="background:#130E29;border-radius:14px;padding:16px;border:1px solid rgba(255,255,255,0.1);margin-bottom:20px;">
        <h3 style="font-size:14px;color:#C6FF3D;margin:0 0 10px 0;font-family:monospace;text-transform:uppercase;">What RepoRally provides your Hackathon:</h3>
        <ul style="padding-left:20px;margin:0;color:#ded8ff;font-size:13px;line-height:1.6;">
          <li><strong>3D Holographic Builder Passports:</strong> Customized animated tickets with tamper-proof QR check-in codes.</li>
          <li><strong>Lightweight Link Submissions:</strong> Zero heavy uploads — supports GitHub repos, live demos, and Gamma/Loom presentations.</li>
          <li><strong>Automated Verifiable Certificates:</strong> Instant cryptographically-signed digital credentials with public verification.</li>
          <li><strong>Built-in Admin & Judging Studio:</strong> Track management, team formations, and score evaluations.</li>
        </ul>
      </div>

      <p style="font-size:13px;color:#8B84AD;line-height:1.5;">
        A RepoRally Partner Specialist will reach out to you at <code style="color:#C6FF3D;font-family:monospace;">${proposal.contactEmail}</code> within 24–48 business hours to discuss timeline, tracks, and platform onboarding.
      </p>
    </div>
  `;

  return {
    to: proposal.contactEmail,
    subject: `⚡ We received your Hackathon Proposal: "${proposal.hackathonTitle}" [Ref: ${proposal.refNumber}]`,
    html: shell(`Proposal Received — ${proposal.hackathonTitle}`, body),
  };
}

/**
 * 6. Organizer Approval & Launch: Hackathon Proposal Accepted
 */
export function hostProposalApprovedEmail(params: {
  refNumber: string;
  orgName: string;
  contactName: string;
  contactEmail: string;
  hackathonTitle: string;
  hackathonSlug: string;
  hostKey?: string;
  hackathonUrl?: string;
  adminStudioUrl?: string;
}): EmailMessage {
  const origin = SITE_URL;
  const hackathonUrl = params.hackathonUrl || `${origin}/hackathons/${params.hackathonSlug}`;
  const registerUrl = `${origin}/hackathons/${params.hackathonSlug}/register`;
  const adminStudioUrl =
    params.adminStudioUrl ||
    `${origin}/hackathons/${params.hackathonSlug}/admin${params.hostKey ? `?key=${params.hostKey}` : ""}`;

  const body = `
    <div style="background-color:#0A071B;border:2px solid #C6FF3D;border-radius:20px;padding:24px;color:#ffffff;margin:20px 0;box-shadow:0 10px 25px rgba(0,0,0,0.5);">
      <div style="border-bottom:1px solid rgba(255,255,255,0.15);padding-bottom:12px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;">
        <span style="font-family:monospace;font-size:11px;font-weight:700;letter-spacing:1px;color:#C6FF3D;text-transform:uppercase;">🎉 APPLICATION APPROVED & PROVISIONED</span>
        <span style="font-family:monospace;font-size:13px;font-weight:900;color:#C6FF3D;background:#1A1440;padding:2px 8px;border-radius:4px;border:1px solid rgba(198,255,61,0.4);">${params.refNumber}</span>
      </div>

      <h2 style="font-size:24px;margin:0 0 6px 0;color:#ffffff;font-weight:800;">Congratulations, ${params.contactName}!</h2>
      <p style="font-size:14px;color:#D4CEF5;line-height:1.6;margin:0 0 18px 0;">
        Your proposal for <strong>${params.hackathonTitle}</strong> (${params.orgName}) has been approved by the RepoRally Event Committee. Your official event arena and director studio have been provisioned and are ready for launch!
      </p>

      <div style="background:#130E29;border-radius:14px;padding:18px;border:1px solid rgba(255,255,255,0.15);margin-bottom:20px;">
        <div style="font-family:monospace;font-size:11px;color:#8B84AD;text-transform:uppercase;margin-bottom:10px;">PROVISIONED EVENT PORTALS:</div>
        
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <tr style="border-bottom:1px solid rgba(255,255,255,0.08);">
            <td style="padding:8px 0;color:#8B84AD;font-family:monospace;">PUBLIC ARENA:</td>
            <td style="padding:8px 0;text-align:right;"><a href="${hackathonUrl}" style="color:#C6FF3D;font-weight:700;text-decoration:none;">${hackathonUrl} ↗</a></td>
          </tr>
          <tr style="border-bottom:1px solid rgba(255,255,255,0.08);">
            <td style="padding:8px 0;color:#8B84AD;font-family:monospace;">REGISTRATION LINK:</td>
            <td style="padding:8px 0;text-align:right;"><a href="${registerUrl}" style="color:#C6FF3D;font-weight:700;text-decoration:none;">${registerUrl} ↗</a></td>
          </tr>
          <tr>
            <td style="padding:8px 0;color:#8B84AD;font-family:monospace;">DIRECTOR STUDIO:</td>
            <td style="padding:8px 0;text-align:right;"><a href="${adminStudioUrl}" style="color:#7C5CFF;font-weight:700;text-decoration:none;">${adminStudioUrl} ↗</a></td>
          </tr>
        </table>
      </div>

      <div style="text-align:center;padding:8px 0 16px 0;">
        <a href="${adminStudioUrl}" style="display:inline-block;background:#C6FF3D;color:#0A071B;padding:14px 28px;border-radius:12px;text-decoration:none;font-weight:900;font-size:14px;font-family:monospace;letter-spacing:0.5px;">OPEN DIRECTOR STUDIO →</a>
      </div>

      <div style="margin-top:16px;font-size:13px;line-height:1.6;color:#ded8ff;border-top:1px solid rgba(255,255,255,0.1);padding-top:16px;">
        <h4 style="font-size:14px;color:#ffffff;margin:0 0 8px 0;">Next Onboarding Steps:</h4>
        <ul style="padding-left:20px;margin:0 0 12px 0;color:#a59fcf;">
          <li><strong>Share Registration:</strong> Distribute your registration link to your community to start minting 3D Holographic Passports.</li>
          <li><strong>Manage Roster & Judging:</strong> Use the Director Studio to view registered builders, submissions, and issue winner credentials.</li>
        </ul>
        <p style="font-size:12px;color:#8B84AD;margin:0;">Need assistance or custom sponsor tracks? Reply directly to this email.</p>
      </div>
    </div>
  `;

  return {
    to: params.contactEmail,
    subject: `🚀 Approved: Your Hackathon "${params.hackathonTitle}" is Ready on RepoRally! [Ref: ${params.refNumber}]`,
    html: shell(`Congratulations! ${params.hackathonTitle} is Approved 🚀`, body),
  };
}




/**
 * Certificate delivery: tells a builder their certificate is ready and links to the
 * printable certificate page and the public verification page.
 */
export function certificateEmail(params: {
  to: string;
  name: string;
  hackathonTitle: string;
  awardTitle: string;
  certNumber: string;
  certUrl: string;
}): EmailMessage {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const verifyUrl = `${SITE_URL}/verify/${encodeURIComponent(params.certNumber)}`;
  const html = `
  <div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px">
    <div style="font-size:13px;font-weight:700;letter-spacing:.08em;color:#7c5cff">REPORALLY</div>
    <h1 style="font-size:22px;margin:12px 0">Your certificate is ready, ${esc(params.name)}</h1>
    <p style="font-size:14px;line-height:1.6;color:#333">Thank you for taking part in <strong>${esc(params.hackathonTitle)}</strong>. Your official certificate has been issued.</p>
    <div style="background:#0A071B;border:2px solid #7c5cff;border-radius:16px;padding:20px;margin:18px 0;color:#fff">
      <div style="font-family:monospace;font-size:11px;font-weight:700;letter-spacing:1px;color:#C6FF3D;text-transform:uppercase">${esc(params.awardTitle)}</div>
      <div style="font-size:20px;font-weight:800;margin:8px 0 2px">${esc(params.name)}</div>
      <div style="font-family:monospace;font-size:12px;color:#D4CEF5">Certificate ID: ${esc(params.certNumber)}</div>
      <div style="margin-top:16px">
        <a href="${params.certUrl}" style="display:inline-block;background:#C6FF3D;color:#0A071B;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:900;font-size:14px">VIEW &amp; DOWNLOAD CERTIFICATE &rarr;</a>
      </div>
    </div>
    <p style="font-size:13px;line-height:1.6;color:#555">You can print it or save it as a PDF from the certificate page (it prints on a single A4 landscape page), and share it on LinkedIn or X. Anyone can confirm it is genuine here: <a href="${verifyUrl}" style="color:#7c5cff;font-weight:700">${verifyUrl}</a></p>
    <p style="color:#8b84ad;font-size:12px;margin-top:24px">You received this because you registered for ${esc(params.hackathonTitle)} on RepoRally. Reply to this email if you have questions.</p>
  </div>`;
  return {
    to: params.to,
    subject: `Your certificate: ${params.awardTitle} — ${params.hackathonTitle}`,
    html,
  };
}

/** Deadline for the offline / online form, shown in the Bolo & Build update email. */
export const BOLO_FORM_DEADLINE = "Friday 11 December, 8:00 pm IST";

/**
 * Bolo & Build: welcome + event update sent to everyone registered, asking
 * them to say whether they will join in person (GPCET, Kurnool) or online.
 * Styled in the RepoRally palette (ink #0B0820, purple #7C5CFF, lime #C6FF3D).
 */
export function boloUpdateEmail(params: { to: string; name: string; formUrl: string }): EmailMessage {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const first = (params.name || "").trim().split(/\s+/)[0] || "there";
  const INK = "#0B0820", CARD = "#151033", CARD2 = "#1D1647", LIME = "#C6FF3D", PURPLE = "#7C5CFF", TEXT = "#FFFFFF", SOFT = "#D4CEF5", MUTED = "#8E88B8";
  const font = "-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif";
  const li = (t: string) => `<li style="margin:0 0 8px;color:${SOFT}">${t}</li>`;
  const h2 = (t: string) => `<h2 style="font-family:${font};font-size:18px;font-weight:800;color:${TEXT};margin:0 0 10px">${t}</h2>`;
  const card = (inner: string, bg = CARD, border = "") =>
    `<tr><td style="padding:0 20px 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${bg};${border}border-radius:16px"><tr><td style="padding:22px 24px;font-family:${font};font-size:14px;line-height:1.65;color:${SOFT}">${inner}</td></tr></table></td></tr>`;
  const bannerUrl = `${SITE_URL}/email/bolo-and-build-banner.png`;
  const html = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="color-scheme" content="dark light"><meta name="supported-color-schemes" content="dark light"></head>
<body style="margin:0;padding:0;background:${INK}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${INK}" style="background:${INK}"><tr><td align="center" style="padding:16px 0">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:${INK}">
  <tr><td style="padding:0 20px 14px"><a href="${SITE_URL}/hackathons/bolo-and-build" style="text-decoration:none"><img src="${bannerUrl}" width="560" alt="Bolo &amp; Build: build for India, say every line out loud. Sunday 13 December 2026, Kurnool and online." style="display:block;width:100%;max-width:560px;height:auto;border-radius:16px;border:0"></a></td></tr>
  ${card(`<div style="font-family:'Courier New',monospace;font-size:12px;font-weight:700;letter-spacing:1.5px;color:${LIME};text-transform:uppercase;margin-bottom:8px">You are in</div>
    <h1 style="font-family:${font};font-size:26px;font-weight:800;line-height:1.2;color:${TEXT};margin:0 0 10px">Congratulations, ${esc(first)}! You are in Bolo &amp; Build</h1>
    <p style="margin:0 0 10px">Congratulations on securing your place in <strong style="color:${TEXT}">Bolo &amp; Build</strong>, the one-day voice-only hackathon from RepoRally. Welcome to RepoRally, where builders write, ship and learn in public. We are glad you are here.</p>
    <p style="margin:0">Here is what you need to know, and one thing to do by Friday evening.</p>`)}
  ${card(`<div style="font-family:'Courier New',monospace;font-size:12px;font-weight:700;letter-spacing:1.5px;color:${LIME};text-transform:uppercase;margin-bottom:8px">Action needed &middot; by ${BOLO_FORM_DEADLINE}</div>
    <div style="font-size:19px;font-weight:800;line-height:1.3;color:${TEXT};margin-bottom:8px">Tell us how you will join: offline or online</div>
    <div style="margin-bottom:16px">It takes one minute, and we need it to plan seats, snacks and logistics. Please fill the form by <strong style="color:${TEXT}">${BOLO_FORM_DEADLINE}</strong>.</div>
    <a href="${esc(params.formUrl)}" style="display:inline-block;background:${LIME};color:${INK};padding:14px 24px;border-radius:12px;text-decoration:none;font-weight:900;font-size:14px;letter-spacing:.3px">OFFLINE OR ONLINE? FILL THE FORM &rarr;</a>
    <div style="margin-top:16px;padding-top:14px;border-top:1px solid #3A2F78;font-size:13px;color:${TEXT}"><strong>No response by then?</strong> We will treat you as attending <strong>online</strong>. There are no last-minute changes, so please do it now.</div>`, CARD2, `border:2px solid ${PURPLE};`)}
  ${card(`${h2("The hackathon")}
    <div style="margin-bottom:12px">A free, one-day hackathon on <strong style="color:${TEXT}">Sunday 13 December 2026, 10:00 to 18:00 IST</strong>. You build an app for India by speaking to a coding agent with Wispr Flow, then publish your build log on RepoRally.</div>
    <div style="margin-bottom:4px"><strong style="color:${LIME}">In person:</strong> G. Pullaiah College of Engineering and Technology (GPCET), Kurnool, Andhra Pradesh. Limited to 100 shortlisted students.</div>
    <div style="margin-bottom:4px"><strong style="color:${LIME}">Online:</strong> from anywhere, same hours, same rules, same prizes.</div>
    <div><strong style="color:${LIME}">At the venue:</strong> we provide snacks and cool drinks. Meals are not provided, so please arrange your own lunch.</div>`)}
  ${card(`${h2("The rules in short")}
    <ul style="margin:0;padding-left:20px">
      ${li("Solo or a team of up to 4. Pick one of five tracks: Health, Farmers, Learning, Small business or Citizens.")}
      ${li("Build by voice: dictate your prompts with Wispr Flow (the free plan works) to any coding agent. Typing is fine for small fixes.")}
      ${li("Start from a blank, public repository, with commits made during the event.")}
      ${li("Submit your repo, a demo video of 3 minutes or less, and your build log published on RepoRally. The build log is required to win a prize.")}
      ${li("Submissions open at kickoff, and the deadline is announced on the day.")}
      ${li("Bring a laptop, a charger and a headset with a mic. Install and test Wispr Flow and your coding agent before Sunday.")}
    </ul>`)}
  ${card(`${h2("What you can win")}
    <ul style="margin:0;padding-left:20px">
      ${li(`<strong style="color:${TEXT}">1st place:</strong> an opportunity to receive an offer for a Founder&#39;s Office role at CareConnect, at CareConnect&#39;s discretion.`)}
      ${li(`<strong style="color:${TEXT}">2nd and 3rd place, Best UI, Best agentic flow:</strong> AI plans such as Claude Code, ChatGPT Go and Gemini.`)}
      ${li(`<strong style="color:${TEXT}">Best build log:</strong> a cash prize for the most upvoted and engaged build log on RepoRally.`)}
      ${li("Every finisher gets a Builder Passport and a certificate anyone can verify.")}
    </ul>
    <div style="margin-top:12px">Everything in full: <a href="${SITE_URL}/hackathons/bolo-and-build" style="color:${LIME};font-weight:700">${SITE_URL.replace(/^https?:\/\//, "")}/hackathons/bolo-and-build</a></div>`)}
  <tr><td style="padding:6px 24px 4px;font-family:${font};font-size:14px;color:${SOFT}">See you on the 13th,<br><strong style="color:${TEXT}">Team RepoRally</strong></td></tr>
  <tr><td style="padding:18px 24px 8px;font-family:${font};font-size:11px;line-height:1.6;color:${MUTED}">You received this because you registered for Bolo &amp; Build on RepoRally. Reply to this email with any question, or to stop getting event updates. Wispr Flow, Claude Code, ChatGPT Go, Gemini and CareConnect are trademarks of their owners; Anthropic, OpenAI, Google and Wispr Flow are not sponsors of this event.</td></tr>
</table></td></tr></table></body></html>`;
  return {
    to: params.to,
    subject: `Congratulations, you are in Bolo & Build! Please tell us offline or online by ${BOLO_FORM_DEADLINE}`,
    html,
  };
}

/** Deadline for the short attendance form in the lunch-update email. */
export const BOLO_LUNCH_DEADLINE = "Saturday 12 December, 12:00 pm IST (noon)";

/**
 * Bolo & Build: short follow-up. Lunch, snacks and cool drinks are now provided
 * at GPCET, and everyone (including online registrants) is welcome to attend in
 * person. Asks for a 2-question answer by noon the next day, for planning.
 */
export function boloLunchEmail(params: { to: string; name: string; formUrl: string }): EmailMessage {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const first = (params.name || "").trim().split(/\s+/)[0] || "there";
  const INK = "#0B0820", CARD = "#151033", CARD2 = "#1D1647", LIME = "#C6FF3D", PURPLE = "#7C5CFF", TEXT = "#FFFFFF", SOFT = "#D4CEF5", MUTED = "#8E88B8";
  const font = "-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif";
  const card = (inner: string, bg = CARD, border = "") =>
    `<tr><td style="padding:0 20px 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${bg};${border}border-radius:16px"><tr><td style="padding:22px 24px;font-family:${font};font-size:14px;line-height:1.65;color:${SOFT}">${inner}</td></tr></table></td></tr>`;
  const bannerUrl = `${SITE_URL}/email/bolo-and-build-banner.png`;
  const html = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="color-scheme" content="dark light"><meta name="supported-color-schemes" content="dark light"></head>
<body style="margin:0;padding:0;background:${INK}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${INK}" style="background:${INK}"><tr><td align="center" style="padding:16px 0">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:${INK}">
  <tr><td style="padding:0 20px 14px"><a href="${SITE_URL}/hackathons/bolo-and-build" style="text-decoration:none"><img src="${bannerUrl}" width="560" alt="Bolo &amp; Build: build for India, say every line out loud. Sunday 13 December 2026, Kurnool and online." style="display:block;width:100%;max-width:560px;height:auto;border-radius:16px;border:0"></a></td></tr>
  ${card(`<div style="font-family:'Courier New',monospace;font-size:12px;font-weight:700;letter-spacing:1.5px;color:${LIME};text-transform:uppercase;margin-bottom:8px">Good news</div>
    <h1 style="font-family:${font};font-size:26px;font-weight:800;line-height:1.2;color:${TEXT};margin:0 0 10px">Lunch is on us, ${esc(first)}</h1>
    <p style="margin:0 0 10px">On <strong style="color:${TEXT}">Sunday 13 December</strong> at <strong style="color:${TEXT}">G. Pullaiah College of Engineering and Technology (GPCET), Kurnool</strong>, we will now provide <strong style="color:${LIME}">lunch, snacks and cool drinks</strong> for everyone who joins in person.</p>
    <p style="margin:0">This includes anyone who registered to join online. If you can come to the college, you are welcome, with the same lunch.</p>`)}
  ${card(`<div style="font-family:'Courier New',monospace;font-size:12px;font-weight:700;letter-spacing:1.5px;color:${LIME};text-transform:uppercase;margin-bottom:8px">Reply by ${BOLO_LUNCH_DEADLINE}</div>
    <div style="font-size:19px;font-weight:800;line-height:1.3;color:${TEXT};margin-bottom:8px">Coming to GPCET, or joining online?</div>
    <div style="margin-bottom:16px">Just two quick questions, under a minute. We need your answer to plan food and seats, so please reply by <strong style="color:${TEXT}">${BOLO_LUNCH_DEADLINE}</strong>.</div>
    <a href="${esc(params.formUrl)}" style="display:inline-block;background:${LIME};color:${INK};padding:14px 24px;border-radius:12px;text-decoration:none;font-weight:900;font-size:14px;letter-spacing:.3px">TELL US: GPCET OR ONLINE? &rarr;</a>
    <div style="margin-top:16px;padding-top:14px;border-top:1px solid #3A2F78;font-size:13px;color:${TEXT}"><strong>No reply by then?</strong> We will treat you as online, and we cannot plan lunch or a seat for you. Answered before? Please answer this short form again, it replaces your earlier reply.</div>`, CARD2, `border:2px solid ${PURPLE};`)}
  ${card(`<div style="margin-bottom:4px"><strong style="color:${LIME}">When:</strong> Sunday 13 December 2026, 10:00 to 18:00 IST</div>
    <div style="margin-bottom:4px"><strong style="color:${LIME}">Where:</strong> GPCET, Kurnool, or online from anywhere (same rules, same prizes)</div>
    <div style="margin-bottom:4px"><strong style="color:${LIME}">Bring:</strong> a laptop, a charger and a headset with a mic</div>
    <div>Full details and rules: <a href="${SITE_URL}/hackathons/bolo-and-build" style="color:${LIME};font-weight:700">${SITE_URL.replace(/^https?:\/\//, "")}/hackathons/bolo-and-build</a></div>`)}
  <tr><td style="padding:6px 24px 4px;font-family:${font};font-size:14px;color:${SOFT}">See you on the 13th,<br><strong style="color:${TEXT}">Team RepoRally</strong></td></tr>
  <tr><td style="padding:18px 24px 8px;font-family:${font};font-size:11px;line-height:1.6;color:${MUTED}">You received this because you registered for Bolo &amp; Build on RepoRally. Reply to this email with any question, or to stop getting event updates. Wispr Flow, Claude Code, ChatGPT Go, Gemini and CareConnect are trademarks of their owners; Anthropic, OpenAI, Google and Wispr Flow are not sponsors of this event.</td></tr>
</table></td></tr></table></body></html>`;
  return {
    to: params.to,
    subject: `Lunch is provided at GPCET! Coming or online? Please reply by Saturday 12 noon`,
    html,
  };
}

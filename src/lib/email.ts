export interface EmailResult {
  ok: boolean;
  configured: boolean;
  error?: string;
}

function getEmailConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim() || "";
  const from =
    process.env.EMAIL_FROM?.trim() || "PrepPulse <onboarding@resend.dev>";
  return { apiKey, from };
}

export async function sendEmail({
  to,
  subject,
  html,
}: {
  to: string | string[];
  subject: string;
  html: string;
}): Promise<EmailResult> {
  const { apiKey, from } = getEmailConfig();
  if (!apiKey) {
    return {
      ok: false,
      configured: false,
      error: "RESEND_API_KEY is not configured in environment variables.",
    };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: Array.isArray(to) ? to : [to],
        subject,
        html,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error("Resend email error:", res.status, errText);
      return {
        ok: false,
        configured: true,
        error: `Email provider error (${res.status}): ${errText}`,
      };
    }

    return { ok: true, configured: true };
  } catch (err: any) {
    console.error("Send email exception:", err);
    return {
      ok: false,
      configured: true,
      error: err?.message || "Failed to send email.",
    };
  }
}

export async function sendNewStudentRegistrationEmail({
  studentName,
  studentEmail,
  method,
  prnNumber,
  mobileNumber,
}: {
  studentName: string;
  studentEmail: string;
  method: "Email Sign-Up" | "Google OAuth";
  prnNumber?: string;
  mobileNumber?: string;
}): Promise<EmailResult> {
  const superAdminEmail = (
    process.env.SUPER_ADMIN_EMAIL || "skpatil6396@gmail.com"
  )
    .trim()
    .toLowerCase();

  return sendEmail({
    to: superAdminEmail,
    subject: `New Student Registered: ${studentName} (${studentEmail})`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
        <h2 style="color: #0f172a; margin-top: 0;">New Student Registration</h2>
        <p style="color: #475569; font-size: 14px; line-height: 1.6;">
          A new candidate has registered on <strong>PrepPulse</strong>:
        </p>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin: 16px 0; font-size: 14px; color: #1e293b;">
          <p style="margin: 4px 0;"><strong>Name:</strong> ${studentName}</p>
          <p style="margin: 4px 0;"><strong>Email:</strong> ${studentEmail}</p>
          <p style="margin: 4px 0;"><strong>Method:</strong> ${method}</p>
          ${prnNumber ? `<p style="margin: 4px 0;"><strong>PRN / Roll No:</strong> ${prnNumber}</p>` : ""}
          ${mobileNumber ? `<p style="margin: 4px 0;"><strong>Mobile:</strong> ${mobileNumber}</p>` : ""}
          <p style="margin: 4px 0;"><strong>Registered At:</strong> ${new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>
        </div>
      </div>
    `,
  });
}

export async function sendOtpEmail(
  toEmail: string,
  fullName: string,
  otpCode: string
): Promise<EmailResult> {
  return sendEmail({
    to: toEmail,
    subject: `PrepPulse Verification Code: ${otpCode}`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
        <h2 style="color: #0f172a; margin-top: 0;">Verify Your PrepPulse Account</h2>
        <p style="color: #475569; font-size: 14px; line-height: 1.6;">
          Hi ${fullName || "Candidate"},<br/>
          Use the 6-digit One-Time Password (OTP) below to verify your email address and complete sign-in:
        </p>
        <div style="margin: 24px 0; padding: 16px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 10px; text-align: center;">
          <span style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #1d4ed8; font-family: monospace;">${otpCode}</span>
        </div>
        <p style="color: #64748b; font-size: 12px;">
          This code expires in 10 minutes. If you did not request this, please ignore this email.
        </p>
      </div>
    `,
  });
}

export async function sendExamScheduleReminderEmail({
  toEmails,
  examTitle,
  startTime,
  endTime,
  duration,
  examUrl,
}: {
  toEmails: string[];
  examTitle: string;
  startTime: string;
  endTime?: string | null;
  duration: number;
  examUrl: string;
}): Promise<{ sentCount: number; configured: boolean; error?: string }> {
  const { apiKey } = getEmailConfig();
  if (!apiKey) {
    return {
      sentCount: 0,
      configured: false,
      error: "RESEND_API_KEY is not configured.",
    };
  }

  const startFormatted = new Date(startTime).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const endFormatted = endTime
    ? new Date(endTime).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : null;

  let sentCount = 0;
  for (const email of toEmails) {
    const res = await sendEmail({
      to: email,
      subject: `Exam Reminder: ${examTitle} Scheduled`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
          <h2 style="color: #0f172a; margin-top: 0;">Scheduled Assessment Reminder</h2>
          <p style="color: #475569; font-size: 14px; line-height: 1.6;">
            A new assessment has been scheduled for you on <strong>PrepPulse</strong>:
          </p>
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin: 16px 0; font-size: 14px; color: #1e293b;">
            <p style="margin: 4px 0;"><strong>Assessment:</strong> ${examTitle}</p>
            <p style="margin: 4px 0;"><strong>Starts:</strong> ${startFormatted}</p>
            ${endFormatted ? `<p style="margin: 4px 0;"><strong>Ends:</strong> ${endFormatted}</p>` : ""}
            <p style="margin: 4px 0;"><strong>Duration:</strong> ${duration} minutes</p>
          </div>
          <a href="${examUrl}" style="display: inline-block; padding: 12px 20px; background: #2563eb; color: #ffffff; text-decoration: none; font-weight: 700; border-radius: 8px; font-size: 14px;">
            Open Assessment Portal
          </a>
        </div>
      `,
    });
    if (res.ok) sentCount++;
  }

  return { sentCount, configured: true };
}

export async function sendExamResultEmail({
  toEmail,
  studentName,
  examTitle,
  score,
  totalMarks,
  percentage,
  status,
  resultsUrl,
}: {
  toEmail: string;
  studentName: string;
  examTitle: string;
  score: number;
  totalMarks: number;
  percentage: string;
  status: string;
  resultsUrl: string;
}): Promise<EmailResult> {
  return sendEmail({
    to: toEmail,
    subject: `Your Result: ${examTitle} — ${score}/${totalMarks} (${percentage}%)`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
        <h2 style="color: #0f172a; margin-top: 0;">Assessment Scorecard</h2>
        <p style="color: #475569; font-size: 14px; line-height: 1.6;">
          Hi ${studentName || "Candidate"},<br/>
          Your assessment <strong>${examTitle}</strong> has been graded.
        </p>
        <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 16px; margin: 16px 0; font-size: 14px; color: #14532d;">
          <p style="margin: 4px 0;"><strong>Score:</strong> ${score} / ${totalMarks} (${percentage}%)</p>
          <p style="margin: 4px 0;"><strong>Status:</strong> ${status.toUpperCase()}</p>
        </div>
        <p style="color: #475569; font-size: 13px;">
          View the full question-by-question answers and step-by-step explanations on your portal:
        </p>
        <a href="${resultsUrl}" style="display: inline-block; padding: 12px 20px; background: #2563eb; color: #ffffff; text-decoration: none; font-weight: 700; border-radius: 8px; font-size: 14px;">
          View Answers &amp; Explanations
        </a>
      </div>
    `,
  });
}

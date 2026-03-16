import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendEmail } from "https://deno.land/x/lovable_email@v1/mod.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const payload = await req.json();
    const team = payload.record || payload;
    const teamName = team.team_name || 'Unknown';
    const college = team.college || 'Not specified';
    const domain = team.domain || 'Not specified';
    const teamId = team.id || 'N/A';

    const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
    const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    // Fetch team members
    const { data: members } = await supabase
      .from('participants')
      .select('name, email, phone, is_team_leader, registration_id')
      .eq('team_id', teamId)
      .order('team_member_number');

    const membersList = members?.map((m: any, i: number) =>
      `<tr>
        <td style="padding:8px;border:1px solid #333;">${i + 1}</td>
        <td style="padding:8px;border:1px solid #333;">${m.name}${m.is_team_leader ? ' ⭐' : ''}</td>
        <td style="padding:8px;border:1px solid #333;">${m.email || '-'}</td>
        <td style="padding:8px;border:1px solid #333;">${m.phone || '-'}</td>
        <td style="padding:8px;border:1px solid #333;">${m.registration_id || '-'}</td>
      </tr>`
    ).join('') || '<tr><td colspan="5" style="padding:8px;">No members found yet</td></tr>';

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#0a0a1a;color:#e0e0e0;padding:24px;border-radius:12px;">
        <h1 style="color:#a855f7;margin-bottom:4px;">🎉 New Team Registered!</h1>
        <p style="color:#888;font-size:14px;">HackMarch 2.0 Registration Alert</p>
        <hr style="border-color:#333;margin:16px 0;">
        <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
          <tr><td style="padding:6px 0;color:#888;">Team Name:</td><td style="padding:6px 0;font-weight:bold;color:#a855f7;">${teamName}</td></tr>
          <tr><td style="padding:6px 0;color:#888;">College:</td><td style="padding:6px 0;">${college}</td></tr>
          <tr><td style="padding:6px 0;color:#888;">Domain:</td><td style="padding:6px 0;">${domain}</td></tr>
        </table>
        <h3 style="color:#a855f7;">Team Members</h3>
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead><tr style="background:#1a1a2e;">
            <th style="padding:8px;border:1px solid #333;">#</th>
            <th style="padding:8px;border:1px solid #333;">Name</th>
            <th style="padding:8px;border:1px solid #333;">Email</th>
            <th style="padding:8px;border:1px solid #333;">Phone</th>
            <th style="padding:8px;border:1px solid #333;">Reg ID</th>
          </tr></thead>
          <tbody>${membersList}</tbody>
        </table>
        <p style="color:#555;font-size:12px;margin-top:16px;">— HackMarch 2.0 Admin</p>
      </div>
    `;

    // Use Supabase's built-in auth.admin to send email via the platform
    const emailResponse = await fetch(
      `${SUPABASE_URL}/functions/v1/process-email-queue`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SERVICE_ROLE_KEY}`,
        },
        body: JSON.stringify({ test: true }),
      }
    ).catch(() => null);

    // Direct SMTP-style send via Supabase Edge runtime
    // Use the enqueue_email RPC if available, otherwise log
    const { error: rpcError } = await supabase.rpc('enqueue_email' as any, {
      p_to: 'Kannadigawork0414@gmail.com',
      p_subject: `🎉 New Registration: ${teamName}`,
      p_html: html,
      p_queue: 'transactional_emails',
      p_from_name: 'HackMarch 2.0',
    });

    if (rpcError) {
      console.log('enqueue_email not available, trying direct send...');
      // Fallback: Use Resend-compatible API via Lovable's email infrastructure
      const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
      if (LOVABLE_API_KEY) {
        const res = await fetch('https://api.lovable.dev/v1/email/send', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${LOVABLE_API_KEY}`,
          },
          body: JSON.stringify({
            to: 'Kannadigawork0414@gmail.com',
            subject: `🎉 New Registration: ${teamName}`,
            html,
          }),
        });
        console.log('Lovable email API response:', res.status, await res.text());
      } else {
        console.error('No LOVABLE_API_KEY available for email sending');
      }
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error sending registration email:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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
    
    // Support both direct call and database webhook format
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

    const membersList = members?.map((m, i) => 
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

    // Send email via Lovable Email API
    const projectId = 'yuwthttqieveemowzvhw';
    const emailRes = await fetch(`https://${projectId}.supabase.co/functions/v1/send-transactional-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SERVICE_ROLE_KEY}`,
      },
      body: JSON.stringify({
        to: 'Kannadigawork0414@gmail.com',
        subject: `🎉 New Registration: ${teamName}`,
        html,
        from_name: 'HackMarch 2.0',
      }),
    });

    // Fallback: if transactional email function doesn't exist, use direct API
    if (!emailRes.ok) {
      const callbackUrl = Deno.env.get('LOVABLE_API_KEY') 
        ? `https://backend.lovable.dev/functions/v1/email/send`
        : null;
      
      if (callbackUrl) {
        await fetch(callbackUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${Deno.env.get('LOVABLE_API_KEY')}`,
          },
          body: JSON.stringify({
            project_id: projectId,
            to: [{ email: 'Kannadigawork0414@gmail.com' }],
            subject: `🎉 New Registration: ${teamName}`,
            html,
            from: { name: 'HackMarch 2.0' },
          }),
        });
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

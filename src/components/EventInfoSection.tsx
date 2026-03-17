const RULES = [
'Teams must consist of 2–4 members',
'Teams must bring their laptops and necessary equipment',
'Use of open source libraries and APIs is allowed',
'Projects must be original and developed during the hackathon',
'Pre-built projects will be disqualified',
'Hackathon has a strict deadline for submission',
'No refunds once registration fee is paid',
'Every team will be given a unique ID for submission',
'Cross-college teams are allowed',
'All participants must carry a valid college ID and Aadhaar card',
'Entry will not be permitted without valid ID documents',
'Organizers have the right to disqualify any team for misconduct'];


const HACKATHON_INFO = [
  { icon: '🚀', text: 'As part of the 8-hour hackathon, you are elected to build an Agentic AI solution for a proposed business problem. Problems come from real-world issues across different industries. 3 different problems will be chosen — all simple and equal in difficulty. Your true test is in understanding the problem and researching a solution using AI tools like ChatGPT.' },
  { icon: '🛠️', text: 'Almost all problems share a common tech stack. Be well versed with: Frontend creation, Backend connection, Database integration (MongoDB or Supabase), VSCode & GitHub for submitting final solutions, and a fair understanding of popular LLM models and how to integrate them into your workflows.' },
  { icon: '🤖', text: 'You are also expected to know how to build AI agents — most business processes will require intelligent execution via agents. The LLM models you choose may come from your own experience.' },
  { icon: '🌐', text: 'You will be given access to high-speed internet and may use any AI assistant models of your choice to build the solution.' },
  { icon: '⚖️', text: 'We value simple solutions that actually work over complex, beautiful solutions that don\'t. Judgement will be made by external examiners from the companies who proposed the problems.' },
];

const FAQ_ITEMS = [
  { q: 'Can you choose the problem?', a: 'No. Once you arrive, you will pick a chit containing the problem statement. Once chosen, you cannot change it.' },
  { q: 'How should I prepare?', a: 'Attend the free masterclass on Agentic AI & app development on 21st March, 9:00 AM – 12:00 PM, provided to all registered applicants online — learn the tech stack one week before and come prepared!' },
];


const AGENDA = [
{ time: '08:00 – 10:00 AM', icon: '🎤', title: 'Registration & Welcome', desc: 'Welcome address and introduction to the Hackathon' },
{ time: '10:00 – 10:30 AM', icon: '💬', title: 'Q&A and Technical Support', desc: 'Real-time assistance for problem-related and technical queries' },
{ time: '10:30 – 11:00 AM', icon: '☕', title: 'Networking & Refreshments', desc: 'Break time! Network with other participants' },
{ time: '11:00 AM – 6:00 PM', icon: '⚡', title: 'HackMarch is LIVE!', desc: 'Hackathon is live — collaborate, code, and conquer' },
{ time: '6:00 PM', icon: '📤', title: 'Project Submission', desc: 'Submissions close at 6:00 PM sharp' },
{ time: '6:00 – 7:00 PM', icon: '🔍', title: 'Code Review & Judging', desc: 'All submissions reviewed — get ready for awards!' },
{ time: '7:00 – 8:00 PM', icon: '🏆', title: 'And the Winners Are… 🎉', desc: 'Announcing the hackathon champions!' }];


const NOTES = [
'🪪 Carry valid college ID + Aadhaar card — mandatory for entry',
'💻 Bring your own laptop and required equipment',
'⏰ Strict 6:00 PM submission deadline — no extensions',
'🆔 Use your unique team ID for all submissions',
'🚫 No refunds after registration fee is paid',
'🤝 Cross-college teams are welcome'];


const cardStyle: React.CSSProperties = {
  background: 'rgba(18,18,32,0.85)',
  border: '1px solid rgba(124,58,237,0.15)',
  borderRadius: '20px',
  padding: '32px',
  backdropFilter: 'blur(12px)',
  marginBottom: '20px'
};

const cardHeading: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: '10px',
  marginBottom: '22px'
};

const cardTitle: React.CSSProperties = {
  color: '#f1f0ff', fontSize: '1.1rem',
  fontWeight: '700', margin: 0
};

import React from 'react';

const EventInfoSection = () =>
<>
    <div style={{
    position: 'relative', zIndex: 10, width: '100%',
    padding: '80px 24px 60px', boxSizing: 'border-box' as const
  }}>
      <div style={{ maxWidth: '1000px', margin: '0 auto' }}>

        {/* Section header */}
        <div style={{ textAlign: 'center', marginBottom: '56px' }}>
          <div style={{
          display: 'inline-flex', alignItems: 'center', gap: '8px',
          background: 'rgba(124,58,237,0.10)',
          border: '1px solid rgba(124,58,237,0.25)',
          borderRadius: '999px', padding: '6px 18px',
          marginBottom: '20px'
        }}>
            <span>📋</span>
            <span style={{ color: '#a855f7', fontSize: '0.75rem', fontWeight: '700', letterSpacing: '0.12em' }}>
              EVENT DETAILS
            </span>
          </div>
          <h2 style={{
          background: 'linear-gradient(135deg, #f1f0ff, #c4b5fd, #7c3aed)',
          WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
          fontSize: 'clamp(1.8rem, 4vw, 2.6rem)',
          fontWeight: '800', lineHeight: 1.2, margin: '0 0 14px',
          fontFamily: "'Space Grotesk', sans-serif"
        }}>
            HackMarch 2.0 — Everything You Need to Know
          </h2>
          <p style={{
          color: 'rgba(241,240,255,0.4)', fontSize: '0.95rem', lineHeight: '1.7',
          maxWidth: '520px', margin: '0 auto'
        }}>
            KLE Society's S Nijalingappa College · Department of Computer Applications
            · Next-Gen 8-Hour Open AI-Innovation Challenge
          </p>
        </div>

        {/* Date/Time + Location row */}
        <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: '20px', marginBottom: '20px'
      }}>
          <div style={{ ...cardStyle, padding: '28px' }}>
            <div style={{ ...cardHeading, marginBottom: '18px' }}>
              <span style={{ fontSize: '1.4rem' }}>📅</span>
              <h3 style={{ ...cardTitle, fontSize: '1rem' }}>Date & Time</h3>
            </div>
            <div style={{ color: 'rgba(241,240,255,0.7)', fontSize: '0.9rem', lineHeight: '1.8' }}>
              <div style={{ marginBottom: '8px' }}>
                <span style={{ color: '#a855f7', fontWeight: '600' }}>📆 Date: </span>28th March 2026
              </div>
              <div style={{ marginBottom: '8px' }}>
                <span style={{ color: '#a855f7', fontWeight: '600' }}>⏰ Time: </span>8:00 AM – 8:00 PM
              </div>
              <div>
                <span style={{ color: '#a855f7', fontWeight: '600' }}>⏱ Duration: </span>8 Hours Hackathon
              </div>
            </div>
          </div>

          <div style={{ ...cardStyle, padding: '28px' }}>
            <div style={{ ...cardHeading, marginBottom: '18px' }}>
              <span style={{ fontSize: '1.4rem' }}>📍</span>
              <h3 style={{ ...cardTitle, fontSize: '1rem' }}>Venue</h3>
            </div>
            <div style={{
            color: 'rgba(241,240,255,0.7)', fontSize: '0.88rem', lineHeight: '1.8', marginBottom: '16px'
          }}>
              KLE Society's S Nijalingappa College<br />
              1040, 28th Cross Road, 2nd Block<br />
              Rajajinagar, Bengaluru, Karnataka 560010
            </div>
            <button
            onClick={() => window.open('https://maps.app.goo.gl/AnRrUFbV8VvAUNeC9', '_blank')}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '6px',
              background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)',
              borderRadius: '8px', padding: '8px 16px',
              color: 'rgba(134,239,172,0.9)', fontSize: '0.78rem', fontWeight: '600',
              cursor: 'pointer', transition: 'all 0.2s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(34,197,94,0.2)';
              e.currentTarget.style.borderColor = 'rgba(34,197,94,0.6)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(34,197,94,0.1)';
              e.currentTarget.style.borderColor = 'rgba(34,197,94,0.3)';
            }}>
            
              🗺️ View on Google Maps
            </button>
          </div>
        </div>

        {/* Rules */}
        <div style={cardStyle}>
          <div style={cardHeading}>
            <span style={{ fontSize: '1.4rem' }}>📜</span>
            <h3 style={cardTitle}>Rules & Guidelines</h3>
          </div>
          <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '12px'
        }}>
            {RULES.map((rule, i) =>
          <div key={i} style={{
            display: 'flex', alignItems: 'flex-start', gap: '10px',
            padding: '10px 14px',
            background: 'rgba(124,58,237,0.06)', border: '1px solid rgba(124,58,237,0.1)',
            borderRadius: '10px'
          }}>
                <span style={{ color: '#a855f7', fontSize: '0.75rem', marginTop: '2px', flexShrink: 0 }}>✦</span>
                <span style={{ color: 'rgba(241,240,255,0.65)', fontSize: '0.85rem', lineHeight: '1.5' }}>{rule}</span>
              </div>
          )}
          </div>
        </div>

        {/* Hackathon Info */}
        <div style={{
        ...cardStyle,
        border: '1px solid rgba(168,85,247,0.25)',
        position: 'relative' as const, overflow: 'hidden'
      }}>
          <div style={{
          position: 'absolute', top: '-40px', right: '-40px',
          width: '200px', height: '200px', borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(124,58,237,0.15) 0%, transparent 70%)',
          pointerEvents: 'none' as const
        }} />
          <div style={cardHeading}>
            <span style={{ fontSize: '1.4rem' }}>🧠</span>
            <h3 style={cardTitle}>Here We Go — What to Expect</h3>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' as const, gap: '12px' }}>
            {HACKATHON_INFO.map((item, i) =>
          <div key={i} style={{
            display: 'flex', alignItems: 'flex-start', gap: '12px',
            padding: '14px 16px',
            background: 'rgba(124,58,237,0.08)', border: '1px solid rgba(124,58,237,0.15)',
            borderRadius: '12px'
          }}>
                <span style={{ fontSize: '1.1rem', flexShrink: 0 }}>{item.icon}</span>
                <span style={{ color: 'rgba(241,240,255,0.7)', fontSize: '0.88rem', lineHeight: '1.6' }}>{item.text}</span>
              </div>
          )}
          </div>

          {/* FAQ */}
          <div style={{ marginTop: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
              <span style={{ fontSize: '1.1rem' }}>❓</span>
              <span style={{ color: '#f1f0ff', fontSize: '0.95rem', fontWeight: '700' }}>FAQ</span>
            </div>
            {FAQ_ITEMS.map((faq, i) =>
          <div key={i} style={{
            padding: '14px 16px', marginBottom: '10px',
            background: 'rgba(124,58,237,0.06)', border: '1px solid rgba(124,58,237,0.12)',
            borderRadius: '12px'
          }}>
                <p style={{ color: '#a855f7', fontSize: '0.88rem', fontWeight: '600', margin: '0 0 6px' }}>{faq.q}</p>
                <p style={{ color: 'rgba(241,240,255,0.65)', fontSize: '0.85rem', lineHeight: '1.6', margin: 0 }}>{faq.a}</p>
              </div>
          )}
          </div>
        </div>

        {/* Agenda */}
        <div style={cardStyle}>
          <div style={{ ...cardHeading, marginBottom: '26px' }}>
            <span style={{ fontSize: '1.4rem' }}>🗓️</span>
            <h3 style={cardTitle}>Event Agenda</h3>
          </div>
          <div style={{ position: 'relative' as const }}>
            <div style={{
            position: 'absolute', left: '75px', top: 0, bottom: 0, width: '2px',
            background: 'linear-gradient(180deg, #7c3aed, rgba(124,58,237,0.1))'
          }} />
            {AGENDA.map((item, i) =>
          <div key={i} style={{
            display: 'flex', gap: '20px',
            marginBottom: i < AGENDA.length - 1 ? '20px' : '0',
            position: 'relative' as const
          }}>
                <div style={{
              width: '68px', flexShrink: 0, textAlign: 'right' as const, paddingTop: '14px'
            }}>
                  <span style={{ color: 'rgba(168,85,247,0.7)', fontSize: '0.68rem', fontWeight: '700', lineHeight: '1.3' }}>
                    {item.time}
                  </span>
                </div>
                <div style={{
              width: '14px', height: '14px', borderRadius: '50%',
              background: 'linear-gradient(135deg, #7c3aed, #a855f7)',
              flexShrink: 0, marginTop: '16px', zIndex: 1,
              boxShadow: '0 0 8px rgba(124,58,237,0.6)'
            }} />
                <div style={{
              flex: 1,
              background: 'rgba(124,58,237,0.06)', border: '1px solid rgba(124,58,237,0.1)',
              borderRadius: '12px', padding: '14px 18px'
            }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '5px' }}>
                    <span style={{ fontSize: '1rem' }}>{item.icon}</span>
                    <span style={{ color: '#f1f0ff', fontSize: '0.9rem', fontWeight: '700' }}>{item.title}</span>
                  </div>
                  <p style={{ color: 'rgba(241,240,255,0.45)', fontSize: '0.8rem', lineHeight: '1.5', margin: 0 }}>
                    {item.desc}
                  </p>
                </div>
              </div>
          )}
          </div>
        </div>

        {/* Important Notes */}
        <div style={{
        background: 'linear-gradient(135deg, rgba(124,58,237,0.12), rgba(168,85,247,0.08))',
        border: '1px solid rgba(168,85,247,0.3)',
        borderRadius: '20px', padding: '28px 32px',
        backdropFilter: 'blur(12px)'
      }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '18px' }}>
            <span style={{ fontSize: '1.4rem' }}>⚠️</span>
            <h3 style={{ color: '#f1f0ff', fontSize: '1rem', fontWeight: '700', margin: 0 }}>Important Notes</h3>
          </div>
          <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '10px'
        }}>
            {NOTES.map((note, i) =>
          <div key={i} style={{
            display: 'flex', alignItems: 'flex-start', gap: '8px',
            color: 'rgba(241,240,255,0.6)', fontSize: '0.83rem', lineHeight: '1.5'
          }}>
                {note}
              </div>
          )}
          </div>
        </div>

      </div>
    </div>

    {/* Divider */}
    <div style={{
    height: '1px',
    background: 'linear-gradient(90deg, transparent, rgba(124,58,237,0.3), transparent)',
    maxWidth: '900px', margin: '0 auto 60px',
    position: 'relative', zIndex: 10
  }} />
  </>;


export default EventInfoSection;
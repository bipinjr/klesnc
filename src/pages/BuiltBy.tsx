import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import lohithPhoto from '@/assets/team/lohith.png';
import bipinPhoto from '@/assets/team/bipin.jpg';
import darshanPhoto from '@/assets/team/darshan.jpg';
import kaushalPhoto from '@/assets/team/kaushal.jpg';

const TEAM_MEMBERS = [
  {
    name: 'Lohith L',
    photo: lohithPhoto,
    linkedin: 'https://www.linkedin.com/in/lohith-l',
    github: 'https://github.com/lohithl',
    gradient: 'linear-gradient(135deg, #7c3aed, #a855f7)',
    glow: 'rgba(124,58,237,0.4)',
  },
  {
    name: 'Bipin A',
    photo: bipinPhoto,
    linkedin: 'https://www.linkedin.com/in/bipinjr',
    github: 'https://github.com/bipina',
    gradient: 'linear-gradient(135deg, #6366f1, #818cf8)',
    glow: 'rgba(99,102,241,0.4)',
  },
  {
    name: 'Darshan H S',
    photo: darshanPhoto,
    linkedin: 'https://www.linkedin.com/in/h-s-darshan-gowda-48911b382/',
    github: 'https://github.com/darshanhs',
    gradient: 'linear-gradient(135deg, #4f46e5, #6366f1)',
    glow: 'rgba(79,70,229,0.4)',
  },
  {
    name: 'Kaushal Ved',
    photo: kaushalPhoto,
    linkedin: 'https://www.linkedin.com/in/kaushal-ved-4675883b1/',
    github: '',
    gradient: 'linear-gradient(135deg, #059669, #34d399)',
    glow: 'rgba(5,150,105,0.4)',
  },
];

interface TeamMember {
  name: string;
  photo: string;
  linkedin: string;
  github: string;
  gradient: string;
  glow: string;
}

function TeamCard({ member, index }: { member: TeamMember; index: number }) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: hovered ? 'rgba(28,24,52,0.98)' : 'rgba(18,18,32,0.85)',
        border: hovered
          ? '1px solid rgba(168,85,247,0.55)'
          : '1px solid rgba(124,58,237,0.15)',
        borderRadius: '24px',
        padding: '40px 28px 32px',
        backdropFilter: 'blur(16px)',
        boxShadow: hovered
          ? `0 0 50px ${member.glow}, 0 20px 60px rgba(0,0,0,0.5)`
          : '0 4px 24px rgba(0,0,0,0.35)',
        transform: hovered ? 'translateY(-8px)' : 'translateY(0)',
        transition: 'all 0.35s cubic-bezier(0.34,1.56,0.64,1)',
        animation: `fadeSlideIn 0.5s ease ${index * 0.15}s both`,
        position: 'relative' as const,
        overflow: 'hidden',
        textAlign: 'center' as const,
      }}
    >
      {/* Gradient top accent line */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '3px',
          background: member.gradient,
          opacity: hovered ? 1 : 0.4,
          transition: 'opacity 0.3s ease',
        }}
      />

      {/* Hover background glow */}
      <div
        style={{
          position: 'absolute',
          top: '-60px',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '260px',
          height: '260px',
          borderRadius: '50%',
          background: `radial-gradient(circle, ${member.glow} 0%, transparent 70%)`,
          opacity: hovered ? 0.7 : 0,
          transition: 'opacity 0.4s ease',
          pointerEvents: 'none',
        }}
      />

      {/* Photo */}
      <div style={{ position: 'relative', width: '120px', height: '120px', margin: '0 auto 24px' }}>
        <div
          style={{
            position: 'absolute',
            inset: '-5px',
            borderRadius: '50%',
            background: member.gradient,
            animation: hovered ? 'rotateRing 3s linear infinite' : 'none',
            opacity: hovered ? 1 : 0.4,
            transition: 'opacity 0.3s ease',
          }}
        />
        <div style={{ position: 'absolute', inset: '-1px', borderRadius: '50%', background: '#0d0d1a' }} />
        <img
          src={member.photo}
          alt={member.name}
          style={{
            position: 'relative',
            zIndex: 2,
            width: '120px',
            height: '120px',
            borderRadius: '50%',
            objectFit: 'cover',
            display: 'block',
            boxShadow: hovered ? `0 0 32px ${member.glow}` : '0 4px 20px rgba(0,0,0,0.5)',
            transition: 'box-shadow 0.3s ease',
          }}
          onError={(e) => {
            const target = e.currentTarget;
            target.style.display = 'none';
            const next = target.nextElementSibling as HTMLElement;
            if (next) next.style.display = 'flex';
          }}
        />
        <div
          style={{
            display: 'none',
            position: 'relative',
            zIndex: 2,
            width: '120px',
            height: '120px',
            borderRadius: '50%',
            background: member.gradient,
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '2.8rem',
            color: 'white',
          }}
        >
          {member.name.charAt(0).toUpperCase()}
        </div>
      </div>

      {/* Name */}
      <h3
        style={{
          color: '#f1f0ff',
          fontSize: '1.3rem',
          fontWeight: '700',
          margin: '0 0 28px',
          letterSpacing: '-0.01em',
          fontFamily: "'Space Grotesk', sans-serif",
        }}
      >
        {member.name}
      </h3>

      {/* Divider */}
      <div style={{ height: '1px', background: 'rgba(255,255,255,0.06)', marginBottom: '22px' }} />

      {/* LinkedIn + GitHub buttons */}
      <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
        <a
          href={member.linkedin}
          target="_blank"
          rel="noopener noreferrer"
          className="team-link-btn"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '7px',
            background: 'rgba(10,102,194,0.13)',
            border: '1px solid rgba(10,102,194,0.35)',
            color: '#60a5fa',
            borderRadius: '10px',
            padding: '10px 20px',
            fontSize: '0.82rem',
            fontWeight: '600',
            textDecoration: 'none',
            transition: 'all 0.2s ease',
            flex: 1,
            justifyContent: 'center',
          }}
          onMouseEnter={(e) => {
            const t = e.currentTarget;
            t.style.background = 'rgba(10,102,194,0.28)';
            t.style.borderColor = 'rgba(10,102,194,0.65)';
            t.style.color = '#93c5fd';
            t.style.transform = 'translateY(-2px)';
            t.style.boxShadow = '0 4px 16px rgba(10,102,194,0.3)';
          }}
          onMouseLeave={(e) => {
            const t = e.currentTarget;
            t.style.background = 'rgba(10,102,194,0.13)';
            t.style.borderColor = 'rgba(10,102,194,0.35)';
            t.style.color = '#60a5fa';
            t.style.transform = 'translateY(0)';
            t.style.boxShadow = 'none';
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
          </svg>
          LinkedIn
        </a>

        <a
          href={member.github}
          target="_blank"
          rel="noopener noreferrer"
          className="team-link-btn"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '7px',
            background: 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(255,255,255,0.12)',
            color: 'rgba(241,240,255,0.6)',
            borderRadius: '10px',
            padding: '10px 20px',
            fontSize: '0.82rem',
            fontWeight: '600',
            textDecoration: 'none',
            transition: 'all 0.2s ease',
            flex: 1,
            justifyContent: 'center',
          }}
          onMouseEnter={(e) => {
            const t = e.currentTarget;
            t.style.background = 'rgba(255,255,255,0.1)';
            t.style.borderColor = 'rgba(255,255,255,0.25)';
            t.style.color = '#f1f0ff';
            t.style.transform = 'translateY(-2px)';
            t.style.boxShadow = '0 4px 16px rgba(0,0,0,0.3)';
          }}
          onMouseLeave={(e) => {
            const t = e.currentTarget;
            t.style.background = 'rgba(255,255,255,0.05)';
            t.style.borderColor = 'rgba(255,255,255,0.12)';
            t.style.color = 'rgba(241,240,255,0.6)';
            t.style.transform = 'translateY(0)';
            t.style.boxShadow = 'none';
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 0C5.374 0 0 5.373 0 12c0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0 1 12 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576C20.566 21.797 24 17.3 24 12c0-6.627-5.373-12-12-12z" />
          </svg>
          GitHub
        </a>
      </div>
    </div>
  );
}

export default function BuiltBy() {
  const navigate = useNavigate();

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'hsl(240 60% 3.5%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '60px 20px 80px',
      }}
    >
      {/* Back button */}
      <button
        onClick={() => navigate(-1)}
        style={{
          position: 'absolute',
          top: '24px',
          left: '24px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          background: 'transparent',
          border: 'none',
          color: 'rgba(241,240,255,0.6)',
          cursor: 'pointer',
          fontSize: '0.9rem',
          transition: 'color 0.2s',
        }}
        onMouseEnter={(e) => (e.currentTarget.style.color = '#f1f0ff')}
        onMouseLeave={(e) => (e.currentTarget.style.color = 'rgba(241,240,255,0.6)')}
      >
        <ArrowLeft size={18} />
        Back
      </button>

      {/* Title */}
      <h1
        className="gradient-text"
        style={{
          fontSize: 'clamp(1.8rem, 4vw, 2.6rem)',
          fontWeight: 800,
          marginBottom: '12px',
          fontFamily: "'Space Grotesk', sans-serif",
        }}
      >
        Built By
      </h1>
      <p style={{ color: 'rgba(241,240,255,0.5)', fontSize: '1rem', marginBottom: '56px' }}>
        The team behind HackMarch 2.0
      </p>

      {/* Cards grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '28px',
          maxWidth: '960px',
          width: '100%',
        }}
      >
        {TEAM_MEMBERS.map((member, i) => (
          <TeamCard key={member.name} member={member} index={i} />
        ))}
      </div>
    </div>
  );
}

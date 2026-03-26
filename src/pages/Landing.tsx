import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import ParticleCanvas from "@/components/ParticleCanvas";
import { useCountdown } from "@/hooks/useCountdown";
import lohithPhoto from "@/assets/team/lohith.png";
import bipinPhoto from "@/assets/team/bipin.jpg";
import darshanPhoto from "@/assets/team/darshan.jpg";
import kaushalPhoto from "@/assets/team/kaushal.jpg";
import kleLogo from "@/assets/kle-logo-new.png";
import hackmarchLogo from "@/assets/hackmarch-logo.png";
import EventInfoSection from "@/components/EventInfoSection";
import certisuredLogo from "@/assets/sponsors/certisured.png";
import builderThinkingLogo from "@/assets/sponsors/builderthinking.png";
import goodAiLogo from "@/assets/sponsors/goodai.png";
import kleSocietyLogo from "@/assets/sponsors/kle-society.png";
import naacLogo from "@/assets/sponsors/naac.png";
import kleMcaLogo from "@/assets/sponsors/kle-mca.png";
import kleBcaLogo from "@/assets/sponsors/kle-bca.webp";
import preethaPhoto from "@/assets/team/preetha.png";
import suhasPhoto from "@/assets/team/suhas.png";
import swethaPhoto from "@/assets/team/swetha.png";
import sharadaPhoto from "@/assets/team/sharada.png";
import shreedharPhoto from "@/assets/team/shreedhar.png";
import tejasPhoto from "@/assets/team/tejas.png";
import surajPhoto from "@/assets/team/suraj.png";
import saiPhoto from "@/assets/team/sai.png";
import manojPhoto from "@/assets/team/manoj.png";
import manojSmPhoto from "@/assets/team/manoj-sm.png";
import raghavaPhoto from "@/assets/team/raghava.png";
import senthilPhoto from "@/assets/team/senthil.png";
import hruthikPhoto from "@/assets/team/hruthik.png";
import principalPhoto from "@/assets/team/principal.jpg";
import harshaPhoto from "@/assets/team/harsha.png";
import gaganPhoto from "@/assets/team/gagan.png";

const TEAM_MEMBERS = [
  {
    name: "Lohith L",
    photo: lohithPhoto,
    linkedin: "https://www.linkedin.com/in/lohithl",
    gradient: "linear-gradient(135deg, #7c3aed, #a855f7)",
    glow: "rgba(124,58,237,0.4)",
  },
  {
    name: "Bipin A",
    photo: bipinPhoto,
    linkedin: "https://www.linkedin.com/in/bipinjr",
    gradient: "linear-gradient(135deg, #6366f1, #818cf8)",
    glow: "rgba(99,102,241,0.4)",
  },
  {
    name: "Darshan H S",
    photo: darshanPhoto,
    linkedin: "https://www.linkedin.com/in/h-s-darshan-gowda-48911b382/",
    gradient: "linear-gradient(135deg, #4f46e5, #6366f1)",
    glow: "rgba(79,70,229,0.4)",
  },
  {
    name: "Kaushal Ved",
    photo: kaushalPhoto,
    linkedin: "https://www.linkedin.com/in/kaushal-ved-4675883b1/",
    gradient: "linear-gradient(135deg, #059669, #34d399)",
    glow: "rgba(5,150,105,0.4)",
  },
];

interface TeamMember {
  name: string;
  photo: string;
  linkedin: string;
  gradient: string;
  glow: string;
}

function MemberCard({ member, index }: { member: TeamMember; index: number }) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: hovered ? "rgba(28,24,52,0.98)" : "rgba(22,20,42,0.95)",
        border: hovered ? "1px solid rgba(168,85,247,0.60)" : "1px solid rgba(124,58,237,0.30)",
        borderRadius: "20px",
        padding: "32px 22px 26px",
        backdropFilter: "blur(14px)",
        boxShadow: hovered
          ? `0 0 40px ${member.glow}, 0 16px 48px rgba(0,0,0,0.5)`
          : `0 0 20px ${member.glow.replace("0.4", "0.12")}, 0 4px 20px rgba(0,0,0,0.3)`,
        transform: hovered ? "translateY(-6px)" : "translateY(0)",
        transition: "all 0.35s cubic-bezier(0.34,1.56,0.64,1)",
        animation: `fadeSlideIn 0.5s ease ${index * 0.15}s both`,
        position: "relative" as const,
        overflow: "hidden",
        textAlign: "center" as const,
        cursor: "default",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: "2.5px",
          background: member.gradient,
          opacity: hovered ? 1 : 0.35,
          transition: "opacity 0.3s ease",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: "-50px",
          left: "50%",
          transform: "translateX(-50%)",
          width: "220px",
          height: "220px",
          borderRadius: "50%",
          background: `radial-gradient(circle, ${member.glow} 0%, transparent 70%)`,
          opacity: hovered ? 0.6 : 0,
          transition: "opacity 0.4s ease",
          pointerEvents: "none",
        }}
      />
      <div style={{ position: "relative", width: "100px", height: "100px", margin: "0 auto 18px" }}>
        <div
          style={{
            position: "absolute",
            inset: "-4px",
            borderRadius: "50%",
            background: member.gradient,
            animation: hovered ? "rotateRing 3s linear infinite" : "none",
            opacity: hovered ? 1 : 0.35,
            transition: "opacity 0.3s ease",
          }}
        />
        <div style={{ position: "absolute", inset: "-1px", borderRadius: "50%", background: "#0d0d1a" }} />
        <img
          src={member.photo}
          alt={member.name}
          style={{
            position: "relative",
            zIndex: 2,
            width: "100px",
            height: "100px",
            borderRadius: "50%",
            objectFit: "cover",
            objectPosition: "top center",
            display: "block",
            boxShadow: hovered ? `0 0 24px ${member.glow}` : "0 4px 16px rgba(0,0,0,0.45)",
            transition: "box-shadow 0.3s ease",
          }}
          onError={(e) => {
            const target = e.currentTarget;
            target.style.display = "none";
            const next = target.nextElementSibling as HTMLElement;
            if (next) next.style.display = "flex";
          }}
        />

        <div
          style={{
            display: "none",
            position: "relative",
            zIndex: 2,
            width: "100px",
            height: "100px",
            borderRadius: "50%",
            background: member.gradient,
            alignItems: "center",
            justifyContent: "center",
            fontSize: "2.4rem",
            color: "white",
            fontWeight: "700",
          }}
        >
          {member.name.charAt(0).toUpperCase()}
        </div>
      </div>
      <h3
        style={{
          color: "#f1f0ff",
          fontSize: "1.1rem",
          fontWeight: "700",
          margin: "0 0 22px",
          letterSpacing: "-0.01em",
          fontFamily: "'Space Grotesk', sans-serif",
        }}
      >
        {member.name}
      </h3>
      <div style={{ height: "1px", background: "rgba(255,255,255,0.06)", marginBottom: "18px" }} />
      <a
        href={member.linkedin}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "8px",
          background: "rgba(10,102,194,0.13)",
          border: "1px solid rgba(10,102,194,0.35)",
          color: "#60a5fa",
          borderRadius: "10px",
          padding: "10px 16px",
          fontSize: "0.82rem",
          fontWeight: "600",
          textDecoration: "none",
          transition: "all 0.2s ease",
          width: "100%",
          boxSizing: "border-box" as const,
        }}
        onMouseEnter={(e) => {
          const t = e.currentTarget;
          t.style.background = "rgba(10,102,194,0.28)";
          t.style.borderColor = "rgba(10,102,194,0.65)";
          t.style.color = "#93c5fd";
          t.style.transform = "translateY(-2px)";
          t.style.boxShadow = "0 4px 14px rgba(10,102,194,0.3)";
        }}
        onMouseLeave={(e) => {
          const t = e.currentTarget;
          t.style.background = "rgba(10,102,194,0.13)";
          t.style.borderColor = "rgba(10,102,194,0.35)";
          t.style.color = "#60a5fa";
          t.style.transform = "translateY(0)";
          t.style.boxShadow = "none";
        }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
          <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
        </svg>
        Connect on LinkedIn
      </a>
    </div>
  );
}

const Landing = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState({ checkedIn: 0, total: 0, teamsChecked: 0, totalTeams: 0, paymentVerified: 0 });
  const [eventDate, setEventDate] = useState<string | null>(null);

  useEffect(() => {
    const fetchStats = async () => {
      const { data: eventStats } = await supabase.rpc("get_public_event_stats");
      if (eventStats) {
        const s = eventStats as any;
        setStats({
          checkedIn: s.checked_in_count || 0,
          total: s.total_participants || 0,
          teamsChecked: s.teams_fully_done || 0,
          totalTeams: s.total_teams || 0,
          paymentVerified: 0,
        });
      }
    };

    const fetchEventDate = async () => {
      const { data } = await supabase.from("event_settings").select("event_date, event_name").single();
      if (data?.event_date) {
        setEventDate(`${data.event_date}T10:00:00`);
      }
    };

    fetchStats();
    fetchEventDate();
  }, []);

  const timeLeft = useCountdown(eventDate);

  return (
    <div
      className="relative min-h-screen flex flex-col bg-background"
      style={{ overflowX: "hidden", overflowY: "visible" }}
    >
      <ParticleCanvas />

      {/* Hero section — fits exactly one viewport */}
      <div
        className="relative z-10"
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "40px 24px 20px",
          textAlign: "center" as const,
        }}
      >
        <div style={{ animation: "fadeSlideIn 0.6s ease-out" }}>
          <h1
            style={{
              fontSize: "clamp(2.2rem, 6vw, 4rem)",
              fontWeight: 800,
              marginBottom: "8px",
              fontFamily: "'Space Grotesk', sans-serif",
            }}
            className="gradient-text"
          >
            ⚡ HackMarch 2.0
          </h1>
          <p
            style={{
              fontSize: "clamp(0.85rem, 2vw, 1.1rem)",
              color: "hsl(var(--muted-foreground))",
              marginBottom: "24px",
              maxWidth: "500px",
              marginLeft: "auto",
              marginRight: "auto",
            }}
          >
            ​INDUSTRY GRADE HACKATHON ON N8N AGENTIC AI
          </p>
        </div>

        <div
          className="flex flex-col sm:flex-row gap-3 justify-center mb-4"
          style={{ animation: "fadeSlideIn 0.8s ease-out" }}
        >
          <button
            onClick={() => navigate("/register")}
            className="px-7 py-3 rounded-xl font-semibold text-primary-foreground gradient-purple-bg btn-glow transition-all duration-200"
            style={{ fontSize: "0.9rem" }}
          >
            🚀 Register Your Team
          </button>
          <button
            onClick={() => navigate("/admin/login")}
            className="px-7 py-3 rounded-xl font-semibold border border-primary text-primary hover:bg-primary/10 btn-glow transition-all duration-200"
            style={{ fontSize: "0.9rem" }}
          >
            🔒 Admin Check-In Login
          </button>
        </div>

        <div className="flex flex-wrap justify-center gap-4 mb-5" style={{ animation: "fadeSlideIn 0.9s ease-out" }}>
          <button
            onClick={() => navigate("/admin/login")}
            className="text-xs text-muted-foreground hover:text-primary transition-colors underline-offset-4 hover:underline"
          >
            Admin Login →
          </button>
          <button
            onClick={() => navigate("/register/track")}
            className="text-xs text-muted-foreground hover:text-primary transition-colors underline-offset-4 hover:underline"
          >
            Track Registration →
          </button>
          <a
            href="https://drive.google.com/drive/folders/1mYyebAlKacSCrde3d-T8-lSWK6-k-4O3?usp=sharing"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-muted-foreground hover:text-primary transition-colors underline-offset-4 hover:underline"
          >
            📄 Brochure & Poster →
          </a>
        </div>

        {/* Countdown Timer */}
        {timeLeft && (
          <div className="mb-5" style={{ animation: "fadeSlideIn 0.95s ease-out" }}>
            {timeLeft.isLive ? (
              <div
                className="inline-flex items-center gap-3 px-6 py-3 rounded-2xl"
                style={{
                  background: "rgba(16,185,129,0.1)",
                  border: "1px solid rgba(16,185,129,0.3)",
                  animation: "livePulse 3s ease-in-out infinite",
                }}
              >
                <div
                  className="w-2.5 h-2.5 rounded-full bg-success"
                  style={{ animation: "pulse-glow 2s ease-in-out infinite" }}
                />
                <span className="text-base font-display font-bold text-success">HackMarch 2.0 is LIVE NOW!</span>
                <div
                  className="w-2.5 h-2.5 rounded-full bg-success"
                  style={{ animation: "pulse-glow 2s ease-in-out infinite" }}
                />
              </div>
            ) : (
              <div>
                <div
                  style={{
                    fontSize: "0.7rem",
                    color: "hsl(var(--muted-foreground))",
                    fontWeight: 600,
                    letterSpacing: "0.12em",
                    marginBottom: "10px",
                  }}
                >
                  HACKMARCH 2.0 BEGINS IN
                </div>
                <div className="flex justify-center items-center gap-1">
                  {[
                    { value: timeLeft.days, label: "DAYS" },
                    { value: timeLeft.hours, label: "HOURS" },
                    { value: timeLeft.minutes, label: "MINUTES" },
                    { value: timeLeft.seconds, label: "SECONDS" },
                  ].map(({ value, label }, i) => (
                    <div key={label} className="flex items-center">
                      <div
                        className="glass rounded-lg px-3 py-2 min-w-[58px]"
                        style={{ borderTop: "2px solid hsl(var(--primary))" }}
                      >
                        <div
                          style={{ fontSize: "clamp(1.2rem, 3vw, 1.6rem)" }}
                          className="font-display font-bold text-foreground"
                        >
                          {String(value).padStart(2, "0")}
                        </div>
                        <div
                          style={{
                            fontSize: "0.5rem",
                            color: "hsl(var(--muted-foreground))",
                            fontWeight: 600,
                            letterSpacing: "0.1em",
                            marginTop: "2px",
                          }}
                        >
                          {label}
                        </div>
                      </div>
                      {i < 3 && (
                        <span
                          className="text-lg font-bold text-primary mx-0.5"
                          style={{ animation: "colonBlink 1s ease-in-out infinite" }}
                        >
                          :
                        </span>
                      )}
                    </div>
                  ))}
                </div>
                <div style={{ fontSize: "0.72rem", color: "hsl(var(--muted-foreground))", marginTop: "10px" }}>
                  28 March 2026 • BCA - KLE S.Nijalingappa College • 8 Hours
                </div>
              </div>
            )}
          </div>
        )}

        {/* College Logo + Venue */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "12px",
            margin: "10px 0 16px",
            animation: "fadeSlideIn 1s ease-out",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.08)",
              borderRadius: "16px",
              padding: "10px 20px",
              backdropFilter: "blur(8px)",
            }}
          >
            <img
              src={kleLogo}
              alt="KLE BCA College"
              style={{
                height: "44px",
                width: "auto",
                objectFit: "contain",
                borderRadius: "6px",
                filter: "drop-shadow(0 0 8px rgba(255,255,255,0.15))",
              }}
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = "none";
              }}
            />

            <div style={{ textAlign: "left" }}>
              <div style={{ color: "#f1f0ff", fontSize: "0.9rem", fontWeight: "700", lineHeight: 1.2 }}>KLE 'S Nijalingappa College</div>
              <div style={{ color: "rgba(241,240,255,0.4)", fontSize: "0.72rem", fontWeight: "500" }}>
                S.Nijalingappa College, Bengaluru
              </div>
            </div>
          </div>

          <a
            href="https://maps.app.goo.gl/AnRrUFbV8VvAUNeC9"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "7px",
              background: "rgba(34,197,94,0.08)",
              border: "1px solid rgba(34,197,94,0.25)",
              borderRadius: "999px",
              padding: "7px 18px",
              color: "rgba(134,239,172,0.85)",
              fontSize: "0.8rem",
              fontWeight: "600",
              textDecoration: "none",
              transition: "all 0.2s ease",
              letterSpacing: "0.02em",
            }}
            onMouseEnter={(e) => {
              const t = e.currentTarget;
              t.style.background = "rgba(34,197,94,0.15)";
              t.style.borderColor = "rgba(34,197,94,0.5)";
              t.style.color = "rgba(134,239,172,1)";
              t.style.transform = "translateY(-1px)";
              t.style.boxShadow = "0 4px 14px rgba(34,197,94,0.2)";
            }}
            onMouseLeave={(e) => {
              const t = e.currentTarget;
              t.style.background = "rgba(34,197,94,0.08)";
              t.style.borderColor = "rgba(34,197,94,0.25)";
              t.style.color = "rgba(134,239,172,0.85)";
              t.style.transform = "translateY(0)";
              t.style.boxShadow = "none";
            }}
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            📍 View Venue on Google Maps
          </a>
        </div>
        {/* Free Masterclass Banner */}
        <div
          style={{
            margin: "20px auto 0",
            maxWidth: "560px",
            background: "linear-gradient(135deg, rgba(34,197,94,0.12), rgba(16,185,129,0.08))",
            border: "1px solid rgba(34,197,94,0.3)",
            borderRadius: "16px",
            padding: "18px 24px",
            textAlign: "center",
            backdropFilter: "blur(10px)",
            animation: "fadeSlideIn 1.2s ease-out",
          }}
        >
          <div
            style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", marginBottom: "8px" }}
          >
            <span style={{ fontSize: "1.2rem" }}>🎓</span>
            <span style={{ color: "#86efac", fontSize: "0.75rem", fontWeight: "700", letterSpacing: "0.1em" }}>
              FREE MASTERCLASS
            </span>
          </div>
          <p
            style={{
              color: "#f1f0ff",
              fontSize: "0.92rem",
              fontWeight: "700",
              margin: "0 0 6px",
              fontFamily: "'Space Grotesk', sans-serif",
            }}
          >
            Free Masterclass — On 24 & 25 March from 6 PM to 8 PM (ONLINE)
          </p>
          <p style={{ color: "rgba(241,240,255,0.5)", fontSize: "0.78rem", margin: "0 0 14px", lineHeight: 1.5 }}>
            Get a head start and prepare for HackMarch 2.0. Join our WhatsApp community for updates & details.
          </p>
          <a
            href="https://chat.whatsapp.com/CFdfzuYujBe3nkG1jxUvao"
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              e.preventDefault();
              window.open("https://chat.whatsapp.com/CFdfzuYujBe3nkG1jxUvao", "_blank", "noopener,noreferrer");
            }}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              background: "rgba(37,211,102,0.15)",
              border: "1px solid rgba(37,211,102,0.4)",
              borderRadius: "999px",
              padding: "9px 22px",
              color: "#25d366",
              fontSize: "0.82rem",
              fontWeight: "700",
              textDecoration: "none",
              transition: "all 0.2s ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "rgba(37,211,102,0.25)";
              e.currentTarget.style.transform = "translateY(-1px)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "rgba(37,211,102,0.15)";
              e.currentTarget.style.transform = "translateY(0)";
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
            </svg>
            Join WhatsApp Community
          </a>
        </div>

        {/* Masterclass Recorded Videos Banner */}
        <div
          style={{
            margin: "16px auto 0",
            maxWidth: "560px",
            background: "linear-gradient(135deg, rgba(34,197,94,0.12), rgba(16,185,129,0.08))",
            border: "1px solid rgba(34,197,94,0.3)",
            borderRadius: "16px",
            padding: "18px 24px",
            textAlign: "center",
            backdropFilter: "blur(10px)",
            animation: "fadeSlideIn 1.3s ease-out",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", marginBottom: "8px" }}>
            <span style={{ fontSize: "1.2rem" }}>🎬</span>
            <span style={{ color: "#86efac", fontSize: "0.75rem", fontWeight: "700", letterSpacing: "0.1em" }}>
              MASTERCLASS RECORDED VIDEOS
            </span>
          </div>
          <p style={{ color: "#f1f0ff", fontSize: "0.92rem", fontWeight: "700", margin: "0 0 6px", fontFamily: "'Space Grotesk', sans-serif" }}>
            Watch the recorded sessions anytime.
          </p>
          <p style={{ color: "rgba(241,240,255,0.5)", fontSize: "0.78rem", margin: "0 0 14px", lineHeight: 1.5 }}>
            Access all masterclass recordings from HackMarch 2.0 at your own pace.
          </p>
          <a
            href="https://drive.google.com/drive/folders/1yPO4c9i8crlbSYLukpVCELtTWl2Ib0EX?usp=sharing"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              background: "rgba(74,222,128,0.15)",
              border: "1px solid rgba(74,222,128,0.4)",
              borderRadius: "999px",
              padding: "9px 22px",
              color: "#4ade80",
              fontSize: "0.82rem",
              fontWeight: "700",
              textDecoration: "none",
              transition: "all 0.2s ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "rgba(74,222,128,0.25)";
              e.currentTarget.style.transform = "translateY(-1px)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "rgba(74,222,128,0.15)";
              e.currentTarget.style.transform = "translateY(0)";
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
            View Recorded Videos
          </a>
        </div>

        <div
          style={{
            margin: "16px auto 0",
            maxWidth: "560px",
            background: "linear-gradient(135deg, rgba(34,197,94,0.12), rgba(16,185,129,0.08))",
            border: "1px solid rgba(34,197,94,0.3)",
            borderRadius: "16px",
            padding: "18px 24px",
            textAlign: "center",
            backdropFilter: "blur(10px)",
            animation: "fadeSlideIn 1.4s ease-out",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", marginBottom: "8px" }}>
            <span style={{ fontSize: "1.2rem" }}>📄</span>
            <span style={{ color: "#86efac", fontSize: "0.75rem", fontWeight: "700", letterSpacing: "0.1em" }}>
              PROBLEM STATEMENTS
            </span>
          </div>
          <p style={{ color: "#f1f0ff", fontSize: "0.92rem", fontWeight: "700", margin: "0 0 6px", fontFamily: "'Space Grotesk', sans-serif" }}>
            Access curated problem statements and resources.
          </p>
          <p style={{ color: "rgba(241,240,255,0.5)", fontSize: "0.78rem", margin: "0 0 14px", lineHeight: 1.5 }}>
            Explore and download problem sets for HackMarch 2.0.
          </p>
          <a
            href="https://drive.google.com/file/d/1JYR560C1Mt-2d_f1hyktqF7IYh1ZbPkL/view?usp=drive_link"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              background: "rgba(74,222,128,0.15)",
              border: "1px solid rgba(74,222,128,0.4)",
              borderRadius: "999px",
              padding: "9px 22px",
              color: "#4ade80",
              fontSize: "0.82rem",
              fontWeight: "700",
              textDecoration: "none",
              transition: "all 0.2s ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "rgba(74,222,128,0.25)";
              e.currentTarget.style.transform = "translateY(-1px)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "rgba(74,222,128,0.15)";
              e.currentTarget.style.transform = "translateY(0)";
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="16" y1="13" x2="8" y2="13" />
              <line x1="16" y1="17" x2="8" y2="17" />
              <polyline points="10 9 9 9 8 9" />
            </svg>
            View Problem Statements
          </a>
        </div>

        {/* Guidelines & Schedule Banner */}
        <div
          style={{
            margin: "16px auto 0",
            maxWidth: "560px",
            background: "linear-gradient(135deg, rgba(34,197,94,0.12), rgba(16,185,129,0.08))",
            border: "1px solid rgba(34,197,94,0.3)",
            borderRadius: "16px",
            padding: "18px 24px",
            textAlign: "center",
            backdropFilter: "blur(10px)",
            animation: "fadeSlideIn 1.6s ease-out",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", marginBottom: "8px" }}>
            <span style={{ fontSize: "1.2rem" }}>📋</span>
            <span style={{ color: "#86efac", fontSize: "0.75rem", fontWeight: "700", letterSpacing: "0.1em" }}>
              HACKMARCH 2.0 – STUDENT GUIDELINES & SCHEDULE
            </span>
          </div>
          <p style={{ color: "#f1f0ff", fontSize: "0.92rem", fontWeight: "700", margin: "0 0 6px", fontFamily: "'Space Grotesk', sans-serif" }}>
            Get all the essential information you need.
          </p>
          <p style={{ color: "rgba(241,240,255,0.5)", fontSize: "0.78rem", margin: "0 0 14px", lineHeight: 1.5 }}>
            Review guidelines, timeline, and schedule for HackMarch 2.0.
          </p>
          <a
            href="https://drive.google.com/file/d/1JYR560C1Mt-2d_f1hyktqF7IYh1ZbPkL/view?usp=drive_link"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              background: "rgba(74,222,128,0.15)",
              border: "1px solid rgba(74,222,128,0.4)",
              borderRadius: "999px",
              padding: "9px 22px",
              color: "#4ade80",
              fontSize: "0.82rem",
              fontWeight: "700",
              textDecoration: "none",
              transition: "all 0.2s ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "rgba(74,222,128,0.25)";
              e.currentTarget.style.transform = "translateY(-1px)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "rgba(74,222,128,0.15)";
              e.currentTarget.style.transform = "translateY(0)";
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 11l3 3L22 4" />
              <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
            </svg>
            View Guidelines & Schedule
          </a>
        </div>


        <div
          className="relative left-0 right-0 text-center mt-5"
          style={{ animation: "bounce 2s ease-in-out infinite" }}
        >
          <span
            style={{
              fontSize: "0.65rem",
              color: "hsl(var(--muted-foreground))",
              letterSpacing: "0.1em",
              display: "block",
              marginBottom: "4px",
            }}
          >
            scroll down
          </span>
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="hsl(var(--muted-foreground))"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ margin: "0 auto" }}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </div>
      </div>

      {/* Event Info Section */}
      <EventInfoSection />

      {/* Institutional Logos */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          padding: "60px 24px 20px",
          textAlign: "center",
        }}
      >
        <div style={{ maxWidth: "900px", margin: "0 auto" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              background: "rgba(124,58,237,0.10)",
              border: "1px solid rgba(124,58,237,0.25)",
              borderRadius: "999px",
              padding: "6px 18px",
              marginBottom: "20px",
            }}
          >
            <span>🏛️</span>
            <span style={{ color: "#a855f7", fontSize: "0.75rem", fontWeight: "700", letterSpacing: "0.12em" }}>
              ORGANIZED BY
            </span>
          </div>
          <h2
            style={{
              background: "linear-gradient(135deg, #f1f0ff, #c4b5fd, #7c3aed)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              fontSize: "clamp(1.4rem, 3vw, 2rem)",
              fontWeight: "800",
              lineHeight: 1.2,
              margin: "0 0 10px",
              fontFamily: "'Space Grotesk', sans-serif",
            }}
          >
            K.L.E. Society's S. Nijalingappa College
          </h2>
          <p style={{ color: "rgba(241,240,255,0.4)", fontSize: "0.88rem", marginBottom: "36px" }}>
            2nd Block, Rajajinagar, Bengaluru-10 · Department of Computer Applications
          </p>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              alignItems: "center",
              gap: "28px",
            }}
          >
            {[
              { src: kleSocietyLogo, alt: "KLE Society", h: 72 },
              { src: naacLogo, alt: "NAAC A+", h: 56 },
              { src: kleMcaLogo, alt: "KLE MCA", h: 48 },
              { src: kleBcaLogo, alt: "KLE BCA", h: 48 },
            ].map((logo) => (
              <div
                key={logo.alt}
                style={{
                  background: "rgba(255,255,255,0.06)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  borderRadius: "14px",
                  padding: "14px 20px",
                  backdropFilter: "blur(8px)",
                }}
              >
                <img src={logo.src} alt={logo.alt} style={{ height: logo.h, width: "auto", objectFit: "contain" }} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Sponsors Section */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          padding: "50px 24px 60px",
          textAlign: "center",
        }}
      >
        <div style={{ maxWidth: "800px", margin: "0 auto" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              background: "rgba(234,179,8,0.10)",
              border: "1px solid rgba(234,179,8,0.25)",
              borderRadius: "999px",
              padding: "6px 18px",
              marginBottom: "20px",
            }}
          >
            <span>🤝</span>
            <span style={{ color: "#facc15", fontSize: "0.75rem", fontWeight: "700", letterSpacing: "0.12em" }}>
              SPONSORED BY
            </span>
          </div>
          <h2
            style={{
              background: "linear-gradient(135deg, #f1f0ff, #fde68a, #facc15)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              fontSize: "clamp(1.4rem, 3vw, 2rem)",
              fontWeight: "800",
              lineHeight: 1.2,
              margin: "0 0 36px",
              fontFamily: "'Space Grotesk', sans-serif",
            }}
          >
            Our Sponsors
          </h2>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              alignItems: "center",
              gap: "24px",
            }}
          >
            {[
              { src: builderThinkingLogo, alt: "Builder Thinking", h: 56 },
              { src: certisuredLogo, alt: "Certisured", h: 48 },
              { src: goodAiLogo, alt: "Good AI", h: 56 },
            ].map((sponsor) => (
              <div
                key={sponsor.alt}
                style={{
                  background: "rgba(255,255,255,0.07)",
                  border: "1px solid rgba(255,255,255,0.12)",
                  borderRadius: "16px",
                  padding: "18px 28px",
                  backdropFilter: "blur(8px)",
                  transition: "all 0.3s ease",
                }}
              >
                <img
                  src={sponsor.src}
                  alt={sponsor.alt}
                  style={{ height: sponsor.h, width: "auto", objectFit: "contain" }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Patronage Section */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          padding: "50px 24px 40px",
          textAlign: "center",
        }}
      >
        <div style={{ maxWidth: "800px", margin: "0 auto" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              background: "rgba(168,85,247,0.10)",
              border: "1px solid rgba(168,85,247,0.25)",
              borderRadius: "999px",
              padding: "6px 18px",
              marginBottom: "20px",
            }}
          >
            <span>🎓</span>
            <span style={{ color: "#a855f7", fontSize: "0.75rem", fontWeight: "700", letterSpacing: "0.12em" }}>
              PATRONAGE
            </span>
          </div>
          <h2
            style={{
              background: "linear-gradient(135deg, #f1f0ff, #c4b5fd, #a855f7)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              fontSize: "clamp(1.4rem, 3vw, 2rem)",
              fontWeight: "800",
              lineHeight: 1.2,
              margin: "0 0 36px",
              fontFamily: "'Space Grotesk', sans-serif",
            }}
          >
            Under the Patronage of
          </h2>
          <div
            style={{
              display: "flex",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                background: "rgba(18,18,32,0.85)",
                border: "1px solid rgba(168,85,247,0.15)",
                borderRadius: "20px",
                padding: "32px 36px 28px",
                backdropFilter: "blur(14px)",
                boxShadow: "0 4px 20px rgba(0,0,0,0.3)",
                textAlign: "center",
                maxWidth: "260px",
                position: "relative",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  height: "2.5px",
                  background: "linear-gradient(135deg, #7c3aed, #a855f7)",
                  opacity: 0.5,
                }}
              />
              <div style={{ position: "relative", width: "110px", height: "110px", margin: "0 auto 16px" }}>
                <div
                  style={{
                    position: "absolute",
                    inset: "-4px",
                    borderRadius: "50%",
                    background: "linear-gradient(135deg, #7c3aed, #a855f7)",
                    opacity: 0.4,
                  }}
                />
                <div style={{ position: "absolute", inset: "-1px", borderRadius: "50%", background: "#0d0d1a" }} />
                <img
                  src={principalPhoto}
                  alt="Dr. Arunkumar B. Sonappanavar"
                  style={{
                    position: "relative",
                    zIndex: 2,
                    width: "110px",
                    height: "110px",
                    borderRadius: "50%",
                    objectFit: "cover",
                    objectPosition: "top center",
                    display: "block",
                    boxShadow: "0 4px 16px rgba(0,0,0,0.45)",
                  }}
                />
              </div>
              <h3
                style={{
                  color: "#f1f0ff",
                  fontSize: "1.1rem",
                  fontWeight: "700",
                  margin: "0 0 6px",
                  fontFamily: "'Space Grotesk', sans-serif",
                }}
              >
                Dr. Arunkumar B. Sonappanavar
              </h3>
              <p
                style={{
                  color: "rgba(196,181,253,0.7)",
                  fontSize: "0.78rem",
                  margin: 0,
                  lineHeight: 1.4,
                }}
              >
                Principal
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Faculty Co-ordinators Section */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          padding: "50px 24px 60px",
          textAlign: "center",
        }}
      >
        <div style={{ maxWidth: "800px", margin: "0 auto" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              background: "rgba(6,182,212,0.10)",
              border: "1px solid rgba(6,182,212,0.25)",
              borderRadius: "999px",
              padding: "6px 18px",
              marginBottom: "20px",
            }}
          >
            <span>👩‍🏫</span>
            <span style={{ color: "#22d3ee", fontSize: "0.75rem", fontWeight: "700", letterSpacing: "0.12em" }}>
              FACULTY CO-ORDINATORS
            </span>
          </div>
          <h2
            style={{
              background: "linear-gradient(135deg, #f1f0ff, #a5f3fc, #06b6d4)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              fontSize: "clamp(1.4rem, 3vw, 2rem)",
              fontWeight: "800",
              lineHeight: 1.2,
              margin: "0 0 36px",
              fontFamily: "'Space Grotesk', sans-serif",
            }}
          >
            Our Faculty Guides
          </h2>
          <div
            className="faculty-grid"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              justifyItems: "center",
              alignItems: "stretch",
              gap: "20px",
              maxWidth: "900px",
              margin: "0 auto",
            }}
          >
            <style>{`
            @media (max-width: 768px) {
              .faculty-grid { grid-template-columns: repeat(2, 1fr) !important; }
            }
            @media (max-width: 480px) {
              .faculty-grid { grid-template-columns: 1fr !important; }
            }
          `}</style>
            {[
              { name: "Sharada C", photo: sharadaPhoto, role: "Co-ordinator  Department of Computer Applications" },
              { name: "Preetha Sarathy P", photo: preethaPhoto, role: "Faculty Co-Ordinator" },
              { name: "Suhas Shreevathsa S", photo: suhasPhoto, role: "Faculty Co-Ordinator" },
              { name: "Swetha Bai M", photo: swethaPhoto, role: "Faculty Co-Ordinator" },
            ].map((faculty, i) => (
              <div
                key={faculty.name}
                style={{
                  background: "rgba(18,18,32,0.85)",
                  border: "1px solid rgba(6,182,212,0.15)",
                  borderRadius: "20px",
                  padding: "32px 28px 28px",
                  backdropFilter: "blur(14px)",
                  boxShadow: "0 4px 20px rgba(0,0,0,0.3)",
                  textAlign: "center",
                  width: "100%",
                  maxWidth: "200px",
                  animation: `fadeSlideIn 0.5s ease ${i * 0.15}s both`,
                  position: "relative",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    right: 0,
                    height: "2.5px",
                    background: "linear-gradient(135deg, #06b6d4, #22d3ee)",
                    opacity: 0.5,
                  }}
                />
                <div style={{ position: "relative", width: "100px", height: "100px", margin: "0 auto 16px" }}>
                  <div
                    style={{
                      position: "absolute",
                      inset: "-4px",
                      borderRadius: "50%",
                      background: "linear-gradient(135deg, #06b6d4, #22d3ee)",
                      opacity: 0.4,
                    }}
                  />
                  <div style={{ position: "absolute", inset: "-1px", borderRadius: "50%", background: "#0d0d1a" }} />
                  <img
                    src={faculty.photo}
                    alt={faculty.name}
                    style={{
                      position: "relative",
                      zIndex: 2,
                      width: "100px",
                      height: "100px",
                      borderRadius: "50%",
                      objectFit: "cover",
                      objectPosition: "top center",
                      display: "block",
                      boxShadow: "0 4px 16px rgba(0,0,0,0.45)",
                    }}
                  />
                </div>
                <h3
                  style={{
                    color: "#f1f0ff",
                    fontSize: "1.05rem",
                    fontWeight: "700",
                    margin: "0 0 6px",
                    fontFamily: "'Space Grotesk', sans-serif",
                  }}
                >
                  {faculty.name}
                </h3>
                <p
                  style={{
                    color: "rgba(34,211,238,0.7)",
                    fontSize: "0.75rem",
                    fontWeight: "600",
                    margin: 0,
                  }}
                >
                  {faculty.role}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Event Organisers Section */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          padding: "50px 24px 60px",
          textAlign: "center",
        }}
      >
        <div style={{ maxWidth: "1000px", margin: "0 auto" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              background: "rgba(168,85,247,0.10)",
              border: "1px solid rgba(168,85,247,0.25)",
              borderRadius: "999px",
              padding: "6px 18px",
              marginBottom: "20px",
            }}
          >
            <span>🎯</span>
            <span style={{ color: "#a855f7", fontSize: "0.75rem", fontWeight: "700", letterSpacing: "0.12em" }}>
              EVENT ORGANISERS
            </span>
          </div>
          <h2
            style={{
              background: "linear-gradient(135deg, #f1f0ff, #c4b5fd, #a855f7)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              fontSize: "clamp(1.4rem, 3vw, 2rem)",
              fontWeight: "800",
              lineHeight: 1.2,
              margin: "0 0 36px",
              fontFamily: "'Space Grotesk', sans-serif",
            }}
          >
            The Organisers
          </h2>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              alignItems: "stretch",
              gap: "24px",
            }}
          >
            {[
              { name: "Shreedhar Pattar", photo: shreedharPhoto },
              { name: "Tejas T R", photo: tejasPhoto },
              { name: "Suraj", photo: surajPhoto },
              { name: "Sai R Kanishka", photo: saiPhoto },
              { name: "Manoj Bharadwaj", photo: manojPhoto },
            ].map((organiser, i) => (
              <div
                key={organiser.name}
                style={{
                  background: "rgba(18,18,32,0.85)",
                  border: "1px solid rgba(168,85,247,0.15)",
                  borderRadius: "20px",
                  padding: "32px 28px 28px",
                  backdropFilter: "blur(14px)",
                  boxShadow: "0 4px 20px rgba(0,0,0,0.3)",
                  textAlign: "center",
                  width: "170px",
                  animation: `fadeSlideIn 0.5s ease ${i * 0.12}s both`,
                  position: "relative",
                  overflow: "hidden",
                }}
              >
                <div style={{ position: "relative", width: "100px", height: "100px", margin: "0 auto 16px" }}>
                  <div
                    style={{
                      position: "absolute",
                      inset: "-4px",
                      borderRadius: "50%",
                      background: "linear-gradient(135deg, #7c3aed, #a855f7)",
                      opacity: 0.4,
                    }}
                  />
                  <div style={{ position: "absolute", inset: "-1px", borderRadius: "50%", background: "#0d0d1a" }} />
                  <img
                    src={organiser.photo}
                    alt={organiser.name}
                    style={{
                      position: "relative",
                      zIndex: 2,
                      width: "100px",
                      height: "100px",
                      borderRadius: "50%",
                      objectFit: "cover",
                      objectPosition: "top center",
                      display: "block",
                      boxShadow: "0 4px 16px rgba(0,0,0,0.45)",
                    }}
                  />
                </div>
                <h3
                  style={{
                    color: "#f1f0ff",
                    fontSize: "1.05rem",
                    fontWeight: "700",
                    margin: "0 0 6px",
                    fontFamily: "'Space Grotesk', sans-serif",
                  }}
                >
                  {organiser.name}
                </h3>
                <p
                  style={{
                    color: "rgba(168,85,247,0.7)",
                    fontSize: "0.75rem",
                    fontWeight: "600",
                    margin: 0,
                  }}
                >
                  Event Organiser
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Divider before Built By */}
      <div
        style={{
          height: "1px",
          background: "linear-gradient(90deg, transparent, rgba(124,58,237,0.3), transparent)",
          maxWidth: "900px",
          margin: "0 auto",
          position: "relative",
          zIndex: 10,
        }}
      />

      {/* Built By Section */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          maxWidth: "960px",
          margin: "0 auto",
          padding: "80px 24px 60px",
          textAlign: "center",
          width: "100%",
        }}
      >
        <div
          style={{
            background: "rgba(124,58,237,0.06)",
            border: "1px solid rgba(124,58,237,0.25)",
            borderRadius: "28px",
            padding: "48px 28px 44px",
            position: "relative",
            overflow: "hidden",
            boxShadow: "0 0 60px rgba(124,58,237,0.15), 0 0 120px rgba(124,58,237,0.05)",
          }}
        >
          {/* Background glow effect */}
          <div
            style={{
              position: "absolute",
              top: "-100px",
              left: "50%",
              transform: "translateX(-50%)",
              width: "500px",
              height: "300px",
              borderRadius: "50%",
              background: "radial-gradient(circle, rgba(124,58,237,0.15) 0%, transparent 70%)",
              pointerEvents: "none",
            }}
          />

          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              background: "rgba(124,58,237,0.15)",
              border: "1px solid rgba(124,58,237,0.4)",
              borderRadius: "999px",
              padding: "8px 20px",
              marginBottom: "20px",
              animation: "newBadgePulse 2s ease-in-out infinite",
            }}
          >
            <span style={{ fontSize: "0.8rem" }}>⚡</span>
            <span
              style={{
                color: "#c4b5fd",
                fontSize: "0.78rem",
                fontWeight: "700",
                letterSpacing: "0.12em",
              }}
            >
              BUILT BY
            </span>
          </div>
          <h2
            style={{
              background: "linear-gradient(135deg, #f1f0ff, #c4b5fd, #a855f7)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              fontSize: "clamp(1.6rem, 4vw, 2.4rem)",
              fontWeight: "800",
              lineHeight: 1.2,
              margin: "0 0 14px",
              fontFamily: "'Space Grotesk', sans-serif",
            }}
          >
            The Team Behind HackMarch 2.0
          </h2>
          <p
            style={{
              color: "rgba(241,240,255,0.45)",
              fontSize: "0.95rem",
              lineHeight: "1.7",
              maxWidth: "460px",
              margin: "0 auto 48px",
            }}
          >
            Designed and built from scratch by 4 developers from BCA - KLE S.Nijalingappa College
          </p>
          <div
            className="built-by-grid"
            style={{
              display: "grid",
              gap: "16px",
              marginBottom: "8px",
              width: "100%",
            }}
          >
            {TEAM_MEMBERS.map((member, index) => (
              <MemberCard key={member.name} member={member} index={index} />
            ))}
          </div>
        </div>
      </div>

      {/* Student Co-ordinators Section */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          padding: "50px 24px 60px",
          textAlign: "center",
        }}
      >
        <div style={{ maxWidth: "1000px", margin: "0 auto" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              background: "rgba(34,211,238,0.10)",
              border: "1px solid rgba(34,211,238,0.25)",
              borderRadius: "999px",
              padding: "6px 18px",
              marginBottom: "20px",
            }}
          >
            <span>🎓</span>
            <span style={{ color: "#22d3ee", fontSize: "0.75rem", fontWeight: "700", letterSpacing: "0.12em" }}>
              STUDENT CO-ORDINATORS
            </span>
          </div>
          <h2
            style={{
              background: "linear-gradient(135deg, #f1f0ff, #a5f3fc, #06b6d4)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              fontSize: "clamp(1.4rem, 3vw, 2rem)",
              fontWeight: "800",
              lineHeight: 1.2,
              margin: "0 0 36px",
              fontFamily: "'Space Grotesk', sans-serif",
            }}
          >
            Student Co-ordinators
          </h2>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              alignItems: "stretch",
              gap: "24px",
            }}
          >
            {[
              { name: "Manoj S M", photo: manojSmPhoto },
              { name: "Raghava G V", photo: raghavaPhoto },
              { name: "Senthilvelan Murugan", photo: senthilPhoto },
              { name: "Hruthik", photo: hruthikPhoto },
            ].map((coord, i) => (
              <div
                key={coord.name}
                style={{
                  background: "rgba(18,18,32,0.85)",
                  border: "1px solid rgba(34,211,238,0.15)",
                  borderRadius: "20px",
                  padding: "32px 28px 28px",
                  backdropFilter: "blur(14px)",
                  boxShadow: "0 4px 20px rgba(0,0,0,0.3)",
                  textAlign: "center",
                  width: "190px",
                  animation: `fadeSlideIn 0.5s ease ${i * 0.12}s both`,
                  position: "relative",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    right: 0,
                    height: "2.5px",
                    background: "linear-gradient(135deg, #06b6d4, #22d3ee)",
                    opacity: 0.5,
                  }}
                />
                <div style={{ position: "relative", width: "100px", height: "100px", margin: "0 auto 16px" }}>
                  <div
                    style={{
                      position: "absolute",
                      inset: "-4px",
                      borderRadius: "50%",
                      background: "linear-gradient(135deg, #06b6d4, #22d3ee)",
                      opacity: 0.4,
                    }}
                  />
                  <div style={{ position: "absolute", inset: "-1px", borderRadius: "50%", background: "#0d0d1a" }} />
                  <img
                    src={coord.photo}
                    alt={coord.name}
                    style={{
                      position: "relative",
                      zIndex: 2,
                      width: "100px",
                      height: "100px",
                      borderRadius: "50%",
                      objectFit: "cover",
                      objectPosition: "top center",
                      display: "block",
                      boxShadow: "0 4px 16px rgba(0,0,0,0.45)",
                    }}
                  />
                </div>
                <h3
                  style={{
                    color: "#f1f0ff",
                    fontSize: "1.05rem",
                    fontWeight: "700",
                    margin: "0 0 6px",
                    fontFamily: "'Space Grotesk', sans-serif",
                  }}
                >
                  {coord.name}
                </h3>
                <p
                  style={{
                    color: "rgba(34,211,238,0.7)",
                    fontSize: "0.75rem",
                    fontWeight: "600",
                    margin: 0,
                  }}
                >
                  Student Co-ordinator
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Social Media Section */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          padding: "50px 24px 60px",
          textAlign: "center",
        }}
      >
        <div style={{ maxWidth: "1000px", margin: "0 auto" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              background: "rgba(236,72,153,0.10)",
              border: "1px solid rgba(236,72,153,0.25)",
              borderRadius: "999px",
              padding: "6px 18px",
              marginBottom: "20px",
            }}
          >
            <span>📱</span>
            <span style={{ color: "#ec4899", fontSize: "0.75rem", fontWeight: "700", letterSpacing: "0.12em" }}>
              SOCIAL MEDIA
            </span>
          </div>
          <h2
            style={{
              background: "linear-gradient(135deg, #f1f0ff, #f9a8d4, #ec4899)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              fontSize: "clamp(1.4rem, 3vw, 2rem)",
              fontWeight: "800",
              lineHeight: 1.2,
              margin: "0 0 36px",
              fontFamily: "'Space Grotesk', sans-serif",
            }}
          >
            Social Media Team
          </h2>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              alignItems: "stretch",
              gap: "24px",
            }}
          >
            {[
              { name: "Harsha N", photo: harshaPhoto },
              { name: "Gagan C", photo: gaganPhoto },
            ].map((member, i) => (
              <div
                key={member.name}
                style={{
                  background: "rgba(18,18,32,0.85)",
                  border: "1px solid rgba(236,72,153,0.15)",
                  borderRadius: "20px",
                  padding: "32px 28px 28px",
                  backdropFilter: "blur(14px)",
                  boxShadow: "0 4px 20px rgba(0,0,0,0.3)",
                  textAlign: "center",
                  width: "190px",
                  animation: `fadeSlideIn 0.5s ease ${i * 0.12}s both`,
                  position: "relative",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    right: 0,
                    height: "2.5px",
                    background: "linear-gradient(135deg, #ec4899, #f9a8d4)",
                    opacity: 0.5,
                  }}
                />
                <div style={{ position: "relative", width: "100px", height: "100px", margin: "0 auto 16px" }}>
                  <div
                    style={{
                      position: "absolute",
                      inset: "-4px",
                      borderRadius: "50%",
                      background: "linear-gradient(135deg, #ec4899, #f9a8d4)",
                      opacity: 0.4,
                    }}
                  />
                  <div style={{ position: "absolute", inset: "-1px", borderRadius: "50%", background: "#0d0d1a" }} />
                  <img
                    src={member.photo}
                    alt={member.name}
                    style={{
                      position: "relative",
                      zIndex: 2,
                      width: "100px",
                      height: "100px",
                      borderRadius: "50%",
                      objectFit: "cover",
                      objectPosition: "top center",
                      display: "block",
                      boxShadow: "0 4px 16px rgba(0,0,0,0.45)",
                    }}
                  />
                </div>
                <h3
                  style={{
                    color: "#f1f0ff",
                    fontSize: "1.05rem",
                    fontWeight: "700",
                    margin: "0 0 6px",
                    fontFamily: "'Space Grotesk', sans-serif",
                  }}
                >
                  {member.name}
                </h3>
                <p
                  style={{
                    color: "rgba(236,72,153,0.7)",
                    fontSize: "0.75rem",
                    fontWeight: "600",
                    margin: 0,
                  }}
                >
                  Social Media
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "8px",
          marginTop: "32px",
          paddingBottom: "40px",
        }}
      >
        <img src={hackmarchLogo} alt="HackMarch Logo" style={{ width: "40px", height: "auto" }} />
        <p style={{ color: "rgba(241,240,255,0.25)", fontSize: "0.75rem", textAlign: "center" }}>
          © {new Date().getFullYear()} KLE S.Nijalingappa College, BCA. All rights reserved.
        </p>
      </div>
    </div>
  );
};

export default Landing;

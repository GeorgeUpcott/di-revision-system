import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DI Revision System",
  description: "Design Integration — Project Revision Management",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen" style={{background:'var(--di-bg)'}}>
        <nav style={{background:'white', borderBottom:'2px solid var(--di-orange)', padding:'12px 24px', display:'flex', alignItems:'center', gap:'20px', position:'sticky', top:0, zIndex:50, boxShadow:'0 1px 4px rgba(0,0,0,0.06)'}}>
          <a href="/" style={{fontWeight:800, color:'var(--di-orange)', fontSize:'15px', letterSpacing:'0.1em', textDecoration:'none'}}>DI</a>
          <span style={{color:'#e0e0e0'}}>|</span>
          <a href="/projects" style={{fontSize:'13px', fontWeight:600, color:'#333', textDecoration:'none'}}>Projects</a>
          <a href="/library" style={{fontSize:'13px', fontWeight:600, color:'#333', textDecoration:'none'}}>Device Library</a>
          <span style={{marginLeft:'auto'}}>
            <span style={{fontSize:'10px', background:'var(--di-orange)', color:'white', padding:'3px 8px', borderRadius:'3px', fontWeight:700, letterSpacing:'0.08em'}}>REVISION MGR</span>
          </span>
        </nav>
        <main style={{maxWidth:'1280px', margin:'0 auto', padding:'32px 24px'}}>
          {children}
        </main>
      </body>
    </html>
  );
}

export function Background() {
  return (
    <>
      <div className="fixed inset-0 -z-10 bg-void" />
      {/* aurora blobs */}
      <div
        className="fixed -z-10 h-[55vw] w-[55vw] rounded-full blur-[120px]"
        style={{
          top: '-10%',
          left: '-8%',
          background: 'radial-gradient(circle, rgba(108,143,179,0.28), transparent 60%)', // FOG haze, not a colour glow
          animation: 'float-slow 16s var(--ease-expo) infinite',
        }}
      />
      <div
        className="fixed -z-10 h-[45vw] w-[45vw] rounded-full blur-[120px]"
        style={{
          bottom: '-12%',
          right: '-6%',
          background: 'radial-gradient(circle, rgba(108,143,179,0.2), transparent 60%)', // FOG haze, not a colour glow
          animation: 'float-slow 22s var(--ease-expo) infinite reverse',
        }}
      />
      {/* subtle grid */}
      <div
        className="fixed inset-0 -z-10 opacity-[0.04]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.6) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
          maskImage: 'radial-gradient(ellipse at 50% 0%, black, transparent 75%)',
        }}
      />
      <div className="grain" />
    </>
  );
}

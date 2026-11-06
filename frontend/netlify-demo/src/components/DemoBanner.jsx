export default function DemoBanner() {
  if (process.env.NEXT_PUBLIC_DEMO_MODE !== "true") return null;

  return (
    <div className="demo-banner" role="status">
      <span className="demo-banner__dot" aria-hidden="true" />
      <span><strong>Demo mode</strong> · Sample data only. No real applications or account changes are made.</span>
    </div>
  );
}

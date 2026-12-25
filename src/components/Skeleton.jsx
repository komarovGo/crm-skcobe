export function Skeleton({ className = '' }) {
  return <span className={'skel ' + className} />;
}

export function FunnelSkeleton() {
  return (
    <div className="funnel">
      {Array.from({ length: 6 }).map((_, i) => (
        <section className="funnel__col" key={i}>
          <Skeleton className="skel-title" />
          <Skeleton className="skel-card" />
          <Skeleton className="skel-card" />
          <Skeleton className="skel-card short" />
        </section>
      ))}
    </div>
  );
}

export function ListSkeleton() {
  return (
    <div className="client-grid">
      {Array.from({ length: 6 }).map((_, i) => (
        <article className="client-card" key={i}>
          <Skeleton className="skel-title" />
          <Skeleton className="skel-line" />
          <Skeleton className="skel-line short" />
        </article>
      ))}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="page-skel">
      <Skeleton className="skel-title wide" />
      <Skeleton className="skel-block" />
      <Skeleton className="skel-block" />
    </div>
  );
}

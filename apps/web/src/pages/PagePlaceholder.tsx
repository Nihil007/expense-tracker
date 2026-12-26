import { CircleDot } from 'lucide-react';

type Props = { title: string };

export function PagePlaceholder({ title }: Props) {
  return (
    <section className="page-placeholder" aria-labelledby="placeholder-title">
      <div className="placeholder-icon"><CircleDot aria-hidden="true" size={21} strokeWidth={1.7} /></div>
      <div>
        <p className="placeholder-kicker">Workspace</p>
        <h2 id="placeholder-title">{title} is ready for the next stage</h2>
        <p className="placeholder-description">This area is reserved for the {title.toLowerCase()} experience.</p>
      </div>
    </section>
  );
}

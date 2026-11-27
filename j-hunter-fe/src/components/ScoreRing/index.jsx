import { scoreTone } from '@/utils/format';

export default function ScoreRing({ score = 0, size = 52 }) {
  const tone = scoreTone(score);
  return (
    <div
      className={`score-ring tone-${tone}`}
      style={{ '--p': `${score * 3.6}deg`, width: size, height: size }}
      title={`Match score ${score}/100`}
    >
      <span>{score}</span>
    </div>
  );
}

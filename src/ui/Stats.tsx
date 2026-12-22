import { type LocalizedText, t } from '@/shared/i18n';
import styles from './styles.module.css';

type Props = {
  /** Steps moved since the start */
  steps: number;
  /** Name of the thing counted in the second row (nodes, agents, ...) */
  countLabel: LocalizedText;
  /** How many of them there are now */
  count: number;
  /** Frames drawn per second. Shows how heavy the work is */
  fps: number;
};

/**
 * Shows how far the simulation has moved, how big it is, and how smoothly it runs.
 *
 * @param props.steps      Steps moved
 * @param props.countLabel Name of what is counted
 * @param props.count      How many there are
 * @param props.fps        Frames drawn per second
 */
export function Stats({ steps, countLabel, count, fps }: Props) {
  return (
    <dl className={styles.stats}>
      <dt>{t({ ja: 'ステップ', en: 'Steps' })}</dt>
      <dd>{steps.toLocaleString()}</dd>
      <dt>{t(countLabel)}</dt>
      <dd>{count.toLocaleString()}</dd>
      <dt>FPS</dt>
      <dd>{Math.round(fps)}</dd>
    </dl>
  );
}

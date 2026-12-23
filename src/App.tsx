import { useEffect, useState } from 'react';
import { Crystal2D } from './view2d/Crystal2D';
import { Crystal3D } from './view3d/Crystal3D';
import { Frost } from './viewFrost/Frost';
import { Winter } from './viewWinter/Winter';
import { capture } from './shared/scene';
import { t } from './shared/i18n';
import { useKeyboardShortcuts } from './shared/useKeyboardShortcuts';
import { LanguageSwitch } from './ui';
import styles from './App.module.css';
import './styles.css';

const views = { crystal: Crystal2D, crystal3: Crystal3D, frost: Frost, winter: Winter };
const screens = [
  {
    id: 'crystal',
    name: { ja: '雪の結晶 2D', en: 'Snow crystal 2D' },
    description: { ja: '水蒸気から育つ六角形', en: 'Hexagonal lattice growth' },
  },
  {
    id: 'crystal3',
    name: { ja: '雪の結晶 3D', en: 'Snow crystal 3D' },
    description: { ja: '板と柱の厚み', en: 'Plates and columns' },
  },
  {
    id: 'frost',
    name: { ja: '窓の霜', en: 'Frost' },
    description: { ja: '熱と枝分かれ', en: 'Heat and branching' },
  },
  {
    id: 'winter',
    name: { ja: '冬の絵', en: 'Winter night' },
    description: { ja: '夜の窓に重ねる', en: 'A layered winter window' },
  },
] as const;
function readScreen() {
  return screens.find((screen) => `#${screen.id}` === location.hash)?.id ?? 'crystal';
}
export function App() {
  const [screen, setScreen] = useState(readScreen);
  useEffect(() => {
    const update = () => setScreen(readScreen());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  useKeyboardShortcuts({
    KeyM: () => {
      location.hash =
        screens[(screens.findIndex((item) => item.id === readScreen()) + 1) % screens.length].id;
    },
  });
  const View = views[screen];
  return (
    <div className={styles.app}>
      {!capture && (
        <header className={styles.header}>
          <h1 className={styles.title}>Snow & Frost</h1>
          <nav className={styles.menu}>
            {screens.map((item) => (
              <button
                key={item.id}
                className={`${styles.tab} ${screen === item.id ? styles.current : ''}`}
                onClick={() => {
                  location.hash = item.id;
                }}
              >
                <span className={styles.tabName}>{t(item.name)}</span>
                <span className={styles.tabDescription}>{t(item.description)}</span>
              </button>
            ))}
          </nav>
          <LanguageSwitch className={styles.langs} />
        </header>
      )}
      <main className={styles.main}>
        <View />
      </main>
    </div>
  );
}

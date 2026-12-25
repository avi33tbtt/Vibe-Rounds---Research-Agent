import { ThemeToggle, Empty } from './ui.jsx';

export default function App() {
  return (
    <>
      <header><strong>VibeRounds Research</strong><nav /><ThemeToggle /></header>
      <main>
        <p className="notice">Prototype. Synthetic data only. Not for clinical use.</p>
        <Empty>Screens are being built.</Empty>
      </main>
    </>
  );
}

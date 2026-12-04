import type { Settings } from '../save/SaveManager';
import type { Quality } from '../three/MatchScene';

interface SettingsScreenProps {
  settings: Settings;
  onChange: (settings: Settings) => void;
  onBack: () => void;
  onClearSaves: () => void;
}

export function SettingsScreen({ settings, onChange, onBack, onClearSaves }: SettingsScreenProps) {
  const update = (patch: Partial<Settings>) => onChange({ ...settings, ...patch });

  return (
    <div className="settings-screen">
      <div className="settings-head">
        <button type="button" className="ghost-btn" onClick={onBack}>
          ← Menu
        </button>
        <div>
          <p className="kicker">Game options</p>
          <h2>Settings</h2>
        </div>
      </div>

      <div className="settings-panel">
        <div className="setting-row">
          <div>
            <strong>Sound</strong>
            <small>Synthesised crowd, kicks and whistle</small>
          </div>
          <div className="segmented">
            <button
              type="button"
              className={settings.sound ? 'is-active' : ''}
              onClick={() => update({ sound: true })}
            >
              On
            </button>
            <button
              type="button"
              className={!settings.sound ? 'is-active' : ''}
              onClick={() => update({ sound: false })}
            >
              Off
            </button>
          </div>
        </div>

        <div className="setting-row">
          <div>
            <strong>Half length</strong>
            <small>Real seconds per half — the clock still reads 45 minutes</small>
          </div>
          <div className="segmented">
            {[60, 120, 180].map((seconds) => (
              <button
                key={seconds}
                type="button"
                className={settings.halfSeconds === seconds ? 'is-active' : ''}
                onClick={() => update({ halfSeconds: seconds })}
              >
                {seconds / 60} min
              </button>
            ))}
          </div>
        </div>

        <div className="setting-row">
          <div>
            <strong>Graphics</strong>
            <small>Balanced disables shadows and caps the pixel ratio</small>
          </div>
          <div className="segmented">
            {(['high', 'balanced'] as Quality[]).map((quality) => (
              <button
                key={quality}
                type="button"
                className={settings.quality === quality ? 'is-active' : ''}
                onClick={() => update({ quality })}
              >
                {quality === 'high' ? 'High' : 'Balanced'}
              </button>
            ))}
          </div>
        </div>

        <div className="setting-row is-stacked">
          <div>
            <strong>Default camera</strong>
            <small>Wide broadcast at 0%, tight behind the play at 100%</small>
          </div>
          <div className="slider-row">
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.cameraZoom}
              onChange={(event) =>
                update({ cameraZoom: Number(event.target.value), cameraZoomChosen: true })
              }
            />
            <span>{Math.round(settings.cameraZoom * 100)}%</span>
          </div>
        </div>

        <div className="setting-row is-stacked">
          <div>
            <strong>Touch controls</strong>
            <small>Size of the stick and action buttons on a phone or tablet</small>
          </div>
          <div className="slider-row">
            <input
              type="range"
              min={0.85}
              max={1.25}
              step={0.05}
              value={settings.controlScale}
              onChange={(event) => update({ controlScale: Number(event.target.value) })}
            />
            <span>{Math.round(settings.controlScale * 100)}%</span>
          </div>
        </div>
      </div>

      <div className="settings-foot">
        <button type="button" className="ghost-btn" onClick={onClearSaves}>
          Clear saved career &amp; tournament
        </button>
        <p className="menu-note">Saves live in this browser only (localStorage).</p>
      </div>
    </div>
  );
}

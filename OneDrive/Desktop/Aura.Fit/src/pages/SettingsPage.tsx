import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  LogOut,
  Save,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useCamera } from '@/hooks/useCamera';
import { loadPreferences, savePreferences } from '@/lib/preferences';
import { deleteAllUserWorkoutData } from '@/services/workoutService';
import type { UserPreferences } from '@/types/workout';

export function SettingsPage() {
  const { user, profile, isSupabaseReady, saveProfile, signOut } = useAuth();
  const { devices } = useCamera();
  const navigate = useNavigate();

  const [username, setUsername] = useState(profile?.username ?? '');
  const [heightCm, setHeightCm] = useState<string>(
    profile?.heightCm != null ? String(profile.heightCm) : ''
  );
  const [weightKg, setWeightKg] = useState<string>(
    profile?.weightKg != null ? String(profile.weightKg) : ''
  );
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadPreferences());

  const [profileMsg, setProfileMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [prefsMsg, setPrefsMsg] = useState<string | null>(null);
  const [dataMsg, setDataMsg] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (profile) {
      setUsername(profile.username);
      setHeightCm(profile.heightCm != null ? String(profile.heightCm) : '');
      setWeightKg(profile.weightKg != null ? String(profile.weightKg) : '');
    }
  }, [profile]);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setSavingProfile(true);
    const parsedHeight = heightCm.trim() ? Number(heightCm) : null;
    const parsedWeight = weightKg.trim() ? Number(weightKg) : null;

    if (
      (parsedHeight !== null && Number.isNaN(parsedHeight)) ||
      (parsedWeight !== null && Number.isNaN(parsedWeight))
    ) {
      setProfileMsg({ type: 'err', text: 'Height and weight must be valid numbers.' });
      setSavingProfile(false);
      return;
    }

    const res = await saveProfile({
      username,
      heightCm: parsedHeight,
      weightKg: parsedWeight,
    });
    setSavingProfile(false);

    if (res.error) {
      setProfileMsg({ type: 'err', text: res.error });
    } else {
      setProfileMsg({ type: 'ok', text: 'Profile updated successfully.' });
    }
  };

  const handleSavePrefs = (next: UserPreferences) => {
    setPrefs(next);
    savePreferences(next);
    setPrefsMsg('Preferences saved to this browser.');
    window.setTimeout(() => setPrefsMsg(null), 2500);
  };

  const handleDeleteWorkoutHistory = async () => {
    const confirmed = window.confirm(
      'Delete all saved workout sessions, sets, and rep scores? This action cannot be undone.'
    );
    if (!confirmed) return;

    const effectiveId = user?.id ?? 'local-preview-user';
    const res = await deleteAllUserWorkoutData(effectiveId);
    if (res.error) {
      setDataMsg(`Deletion failed: ${res.error}`);
    } else {
      setDataMsg('All workout sessions and rep scores have been deleted.');
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-text">Settings</h1>
        <p className="mt-1 text-sm text-muted">
          Manage your athlete profile, measurement units, webcam defaults, and privacy controls.
        </p>
      </div>

      {/* Profile Settings */}
      <section className="aura-panel p-6">
        <div className="flex items-center gap-2.5">
          <User className="h-5 w-5 text-primary" aria-hidden="true" />
          <h2 className="text-base font-semibold text-text">Athlete Profile</h2>
        </div>

        <form onSubmit={handleProfileSave} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="settings-username" className="block text-xs font-medium text-text mb-1.5">
              Display Name
            </label>
            <input
              id="settings-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="athlete"
              disabled={!user}
              className="aura-input disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor="settings-height" className="block text-xs font-medium text-text mb-1.5">
              Height (cm)
            </label>
            <input
              id="settings-height"
              type="number"
              step="0.5"
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              placeholder="e.g. 176"
              disabled={!user}
              className="aura-input disabled:opacity-60"
            />
          </div>

          <div>
            <label htmlFor="settings-weight" className="block text-xs font-medium text-text mb-1.5">
              Weight (kg)
            </label>
            <input
              id="settings-weight"
              type="number"
              step="0.5"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              placeholder="e.g. 72"
              disabled={!user}
              className="aura-input disabled:opacity-60"
            />
          </div>

          <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-2">
            {!user ? (
              <p className="text-xs text-muted">
                {isSupabaseReady
                  ? 'Sign in to sync profile details with Supabase.'
                  : 'Profile cloud sync activates once Supabase .env keys are configured.'}
              </p>
            ) : (
              <p className="text-xs text-muted">Signed in as {user.email}</p>
            )}

            <button
              type="submit"
              disabled={!user || savingProfile}
              className="aura-btn-primary"
            >
              <Save className="h-4 w-4" />
              {savingProfile ? 'Saving…' : 'Save Profile'}
            </button>
          </div>
        </form>

        {profileMsg && (
          <div
            role="status"
            className={`mt-4 flex items-center gap-2 rounded-control border p-3 text-xs ${
              profileMsg.type === 'ok'
                ? 'border-success/35 bg-success/10 text-success'
                : 'border-error/35 bg-error/10 text-error'
            }`}
          >
            {profileMsg.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <AlertCircle className="h-4 w-4" />
            )}
            <span>{profileMsg.text}</span>
          </div>
        )}
      </section>

      {/* Camera & Measurement Preferences */}
      <section className="aura-panel p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Camera className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2 className="text-base font-semibold text-text">Camera & Coaching Preferences</h2>
          </div>
          {prefsMsg && <span className="text-xs font-medium text-success">{prefsMsg}</span>}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pref-unit" className="block text-xs font-medium text-text mb-1.5">
              Measurement System
            </label>
            <select
              id="pref-unit"
              value={prefs.unitSystem}
              onChange={(e) =>
                handleSavePrefs({ ...prefs, unitSystem: e.target.value as 'metric' | 'imperial' })
              }
              className="aura-input"
            >
              <option value="metric">Metric (cm / kg)</option>
              <option value="imperial">Imperial (in / lb)</option>
            </select>
          </div>

          <div>
            <label htmlFor="pref-camera" className="block text-xs font-medium text-text mb-1.5">
              Preferred Camera
            </label>
            <select
              id="pref-camera"
              value={prefs.preferredCameraId ?? ''}
              onChange={(e) =>
                handleSavePrefs({
                  ...prefs,
                  preferredCameraId: e.target.value || null,
                })
              }
              className="aura-input"
            >
              <option value="">System Default Camera</option>
              {devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex items-center justify-between rounded-control border border-border bg-surface-subtle p-3.5 text-xs cursor-pointer">
            <div>
              <p className="font-semibold text-text">Mirror Webcam Preview</p>
              <p className="text-muted">Flip video horizontally like a gym mirror</p>
            </div>
            <input
              type="checkbox"
              checked={prefs.mirrorCamera}
              onChange={(e) => handleSavePrefs({ ...prefs, mirrorCamera: e.target.checked })}
              className="h-4 w-4 accent-[#B9F34A]"
            />
          </label>

          <label className="flex items-center justify-between rounded-control border border-border bg-surface-subtle p-3.5 text-xs cursor-pointer">
            <div>
              <p className="font-semibold text-text">Show Pose Skeleton Overlay</p>
              <p className="text-muted">Render detected joints and joint angles</p>
            </div>
            <input
              type="checkbox"
              checked={prefs.showSkeletonOverlay}
              onChange={(e) =>
                handleSavePrefs({ ...prefs, showSkeletonOverlay: e.target.checked })
              }
              className="h-4 w-4 accent-[#B9F34A]"
            />
          </label>
        </div>
      </section>

      {/* Privacy & Data Management */}
      <section className="aura-panel p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-5 w-5 text-success" aria-hidden="true" />
          <h2 className="text-base font-semibold text-text">Privacy & Account Data</h2>
        </div>

        <div className="rounded-control border border-success/25 bg-success/10 p-4 text-xs leading-relaxed text-text">
          <p className="font-semibold text-success">Local On-Device Computer Vision</p>
          <p className="mt-1 text-muted">
            AURA.FIT runs MediaPipe Pose Landmarker directly inside your browser. Raw webcam frames
            and video streams are never stored on disk, recorded, or transmitted to any server. Only
            numerical workout summaries, set totals, and explainable rep scores are saved when you
            save a session.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <div className="max-w-lg text-xs text-muted">
            <p className="font-semibold text-text">Delete Saved Workout History</p>
            <p className="mt-0.5">
              Permanently remove all your workout sessions, exercise sets, and rep scores. To delete
              your authentication account completely, contact your workspace administrator or remove
              your user from Supabase Auth after clearing workout history.
            </p>
          </div>

          <button
            type="button"
            onClick={handleDeleteWorkoutHistory}
            className="aura-btn-secondary border-error/40 text-error hover:bg-error/10"
          >
            <Trash2 className="h-4 w-4" />
            Delete Workout History
          </button>
        </div>

        {dataMsg && <p className="text-xs font-medium text-primary">{dataMsg}</p>}

        {user && (
          <div className="flex justify-end border-t border-border pt-4">
            <button type="button" onClick={handleSignOut} className="aura-btn-secondary">
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/hooks/useAuth';
import { LiveCoachPage } from '@/pages/LiveCoachPage';
import { WorkoutLibraryPage } from '@/pages/WorkoutLibraryPage';

describe('AURA.FIT UI component checks', () => {
  it('WorkoutLibraryPage labels AI-supported exercises separately from Coming Soon exercises', () => {
    render(
      <MemoryRouter>
        <WorkoutLibraryPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Bodyweight Squats')).toBeInTheDocument();
    expect(screen.getByText('Push-ups')).toBeInTheDocument();
    expect(screen.getByText('Dumbbell Bicep Curls')).toBeInTheDocument();
    expect(screen.getByText('Overhead Shoulder Press')).toBeInTheDocument();
    expect(screen.getByText('Forward / Split Lunges')).toBeInTheDocument();

    expect(screen.getAllByText('AI Supported')).toHaveLength(3);
    expect(screen.getAllByText('Coming Soon')).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: /Detector Coming Soon/i })).toHaveLength(2);
  });

  it('LiveCoachPage renders camera positioning check and privacy notice for squats', () => {
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/coach/squats']}>
          <Routes>
            <Route path="/coach/:exerciseId" element={<LiveCoachPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    expect(screen.getByText('Bodyweight Squats')).toBeInTheDocument();
    expect(screen.getByText(/Camera Setup & Positioning Check/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Enable Camera & Check Framing/i })).toBeInTheDocument();
    expect(screen.getByText(/No raw frames are recorded or uploaded/i)).toBeInTheDocument();
  });

  it('LiveCoachPage blocks unsupported coming-soon exercise with clear navigation', () => {
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/coach/lunges']}>
          <Routes>
            <Route path="/coach/:exerciseId" element={<LiveCoachPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    expect(screen.getByText(/Forward \/ Split Lunges — Coming Soon/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Launch Squat Coach/i })).toBeInTheDocument();
  });
});

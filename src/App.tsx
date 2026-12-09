import React, { Suspense, lazy } from 'react';
import { StudioProvider, useStudio } from '@/hooks/useStudioState';
import { StudioShell } from '@/components/StudioShell';
import { HomeDashboard } from '@/pages/HomeDashboard';
import { ExportModal } from '@/components/ExportModal';

const LiveCameraPage = lazy(() =>
  import('@/pages/LiveCameraPage').then((m) => ({ default: m.LiveCameraPage }))
);
const MaskGalleryPage = lazy(() =>
  import('@/pages/MaskGalleryPage').then((m) => ({ default: m.MaskGalleryPage }))
);
const BackgroundStudioPage = lazy(() =>
  import('@/pages/BackgroundStudioPage').then((m) => ({ default: m.BackgroundStudioPage }))
);
const VideoEditorPage = lazy(() =>
  import('@/pages/VideoEditorPage').then((m) => ({ default: m.VideoEditorPage }))
);
const SubtitlesStudioPage = lazy(() =>
  import('@/pages/SubtitlesStudioPage').then((m) => ({ default: m.SubtitlesStudioPage }))
);
const CoverStudioPage = lazy(() =>
  import('@/pages/CoverStudioPage').then((m) => ({ default: m.CoverStudioPage }))
);
const AudioStudioPage = lazy(() =>
  import('@/pages/AudioStudioPage').then((m) => ({ default: m.AudioStudioPage }))
);
const VideoTranslationPage = lazy(() =>
  import('@/pages/VideoTranslationPage').then((m) => ({ default: m.VideoTranslationPage }))
);
const MicrophoneStudioPage = lazy(() =>
  import('@/pages/MicrophoneStudioPage').then((m) => ({ default: m.MicrophoneStudioPage }))
);
const ProjectsPage = lazy(() =>
  import('@/pages/ProjectsPage').then((m) => ({ default: m.ProjectsPage }))
);
const SettingsPage = lazy(() =>
  import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

const PageLoader: React.FC = () => (
  <div className="flex items-center justify-center h-64 text-sm text-zinc-400">
    Loading FaceFX Studio module...
  </div>
);

const ActiveWorkspace: React.FC = () => {
  const { nav } = useStudio();

  return (
    <>
      {/* Keep LiveCameraPage mounted in its own Suspense boundary so switching to AI Masks or any other tab never unmounts the live camera */}
      <Suspense fallback={nav === 'camera' ? <PageLoader /> : null}>
        <LiveCameraPage isActiveView={nav === 'camera'} currentNav={nav} />
      </Suspense>

      {nav !== 'camera' && (
        <Suspense fallback={<PageLoader />}>
          {nav === 'home' && <HomeDashboard />}
          {nav === 'masks' && <MaskGalleryPage />}
          {nav === 'backgrounds' && <BackgroundStudioPage />}
          {nav === 'mic' && <MicrophoneStudioPage />}
          {nav === 'editor' && <VideoEditorPage />}
          {nav === 'subtitles' && <SubtitlesStudioPage />}
          {nav === 'cover' && <CoverStudioPage />}
          {nav === 'audio' && <AudioStudioPage />}
          {nav === 'translate' && <VideoTranslationPage />}
          {nav === 'projects' && <ProjectsPage />}
          {nav === 'settings' && <SettingsPage />}
        </Suspense>
      )}
    </>
  );
};

export function App() {
  return (
    <StudioProvider>
      <StudioShell>
        <ActiveWorkspace />
      </StudioShell>
      <ExportModal />
    </StudioProvider>
  );
}

export default App;

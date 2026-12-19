import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Navigate } from "react-router";
import { RouterProvider } from "react-router/dom";
import { Layout } from "./components/Layout";
import { ToastProvider } from "./components/Toast";
import "./index.css";
import { ModeProvider } from "./lib/mode";
import { AlbumPage } from "./pages/AlbumPage";
import { AlbumsPage } from "./pages/AlbumsPage";
import { ArtistPage } from "./pages/ArtistPage";
import { ArtistsPage } from "./pages/ArtistsPage";
import { GenrePage } from "./pages/GenrePage";
import { GenresPage } from "./pages/GenresPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { PlaylistPage } from "./pages/PlaylistPage";
import { PlaylistsPage } from "./pages/PlaylistsPage";
import { QueuePage } from "./pages/QueuePage";
import { SearchPage } from "./pages/SearchPage";
import { TracksPage } from "./pages/TracksPage";
import { PlayerProvider } from "./player/PlayerContext";

const queryClient = new QueryClient({
  defaultOptions: {
    // The library only changes when a scan runs; no need to refetch on focus.
    queries: { staleTime: 60_000, refetchOnWindowFocus: false, retry: 1 },
  },
});

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <Navigate to="/albums" replace /> },
      { path: "albums", element: <AlbumsPage /> },
      { path: "albums/:id", element: <AlbumPage /> },
      { path: "artists", element: <ArtistsPage /> },
      { path: "artists/:id", element: <ArtistPage /> },
      { path: "tracks", element: <TracksPage /> },
      { path: "genres", element: <GenresPage /> },
      { path: "genres/:id", element: <GenrePage /> },
      { path: "playlists", element: <PlaylistsPage /> },
      { path: "playlists/:id", element: <PlaylistPage /> },
      { path: "search", element: <SearchPage /> },
      { path: "queue", element: <QueuePage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <PlayerProvider>
          <ModeProvider>
            <RouterProvider router={router} />
          </ModeProvider>
        </PlayerProvider>
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);

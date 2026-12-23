import { GoogleMapsContext, useMapsLibrary } from '@vis.gl/react-google-maps';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import type { LatLng } from '@app/contracts';

interface MapCanvasProps {
  mapId: string;
  initialCenter: LatLng;
  onCenterChange: (center: LatLng) => void;
  onDragStart: () => void;
  children: ReactNode;
}

/**
 * Creates one Google map and shares it with the library's markers and hooks. It replaces the
 * library's own `Map`, which redraws through React on every camera change, up to 60 times a
 * second while driving. The callbacks must keep their identity.
 */
export function MapCanvas({
  mapId,
  initialCenter,
  onCenterChange,
  onDragStart,
  children,
}: MapCanvasProps) {
  const library = useMapsLibrary('maps');
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);

  useEffect(() => {
    if (!library || !container.current) return;
    const created = new library.Map(container.current, {
      mapId,
      // Needed for tilt, rotation and smooth fractional zoom.
      renderingType: google.maps.RenderingType.VECTOR,
      center: initialCenter,
      zoom: 13,
      isFractionalZoomEnabled: true,
      gestureHandling: 'greedy',
      streetViewControl: false,
      mapTypeControl: false,
      fullscreenControl: false,
      cameraControl: false,
      zoomControl: true,
    });
    setMap(created);
    return () => {
      google.maps.event.clearInstanceListeners(created);
      setMap(null);
    };
  }, [library, mapId, initialCenter]);

  useEffect(() => {
    if (!map) return;
    const listeners = [
      map.addListener('dragstart', onDragStart),
      map.addListener('center_changed', () => {
        const center = map.getCenter();
        if (center) onCenterChange(center.toJSON());
      }),
    ];
    return () => {
      for (const listener of listeners) listener.remove();
    };
  }, [map, onCenterChange, onDragStart]);

  const context = useMemo(() => ({ map }), [map]);
  return (
    <>
      <div ref={container} className="h-full w-full" />
      {map && <GoogleMapsContext.Provider value={context}>{children}</GoogleMapsContext.Provider>}
    </>
  );
}

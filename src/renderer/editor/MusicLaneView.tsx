import { setCurrentSlide, useDeckStore, type Deck, type Slide } from '../deck';
import { useSlideImage } from '../render';
import { musicSpans } from './musicLane';
import { useEditorUi } from './uiStore';

const NO_SLIDES: readonly Slide[] = [];

/** A slide's picture at the head of its column. */
function LaneThumb({ slide, deck, path }: { slide: Slide; deck: Deck; path: string | null }) {
  const image = useSlideImage(slide, deck, path, 200);
  const aspect = `${deck.meta.canvas.width} / ${deck.meta.canvas.height}`;
  return (
    <span
      className="lane-thumb"
      style={{ aspectRatio: aspect, background: slide.background.color }}
    >
      {image && <img src={image} alt="" draggable={false} />}
    </span>
  );
}

/**
 * The deck's music across its slides, in order: one bar per song, from the
 * slide that starts it to the last slide it plays on. Each slide is a column
 * headed by its picture. One lane today; loops and further tracks become more
 * lanes under it.
 */
export function MusicLane() {
  // The slides array itself: a stable reference, unlike anything built from it here.
  const slides = useDeckStore((s) => s.deck?.slides) ?? NO_SLIDES;
  const deck = useDeckStore((s) => s.deck);
  const path = useDeckStore((s) => s.path);
  const assets = useDeckStore((s) => s.deck?.assets);
  const current = useDeckStore((s) => s.currentSlideId);
  const spans = musicSpans(slides);
  const openSound = (slideId: string): void => {
    setCurrentSlide(slideId);
    useEditorUi.setState({ rightTab: 'sound' });
  };
  const columns = `var(--lane-label) repeat(${slides.length}, minmax(120px, 176px))`;

  return (
    <div className="music-lane large" data-testid="music-lane">
      <div className="lane-grid" style={{ gridTemplateColumns: columns }}>
        <span className="lane-label">Slide</span>
        {slides.map((sl, i) => (
          <button
            key={sl.id}
            className={sl.id === current ? 'lane-slide current' : 'lane-slide'}
            style={{ gridColumn: i + 2 }}
            onClick={() => setCurrentSlide(sl.id)}
            title={`Go to slide ${i + 1}`}
          >
            {deck && <LaneThumb slide={sl} deck={deck} path={path} />}
            <span>{i + 1}</span>
          </button>
        ))}

        <span className="lane-label">Music</span>
        {slides.map((sl, i) => (
          <span
            key={sl.id}
            className={sl.id === current ? 'lane-cell current' : 'lane-cell'}
            style={{ gridColumn: i + 2, gridRow: 2 }}
          />
        ))}
        {spans.map((span) => {
          const name = assets?.[span.assetId]?.name ?? 'Missing file';
          const length = span.to - span.from + 1;
          return (
            <button
              key={span.slideId}
              className={span.keepPlaying ? 'lane-bar carries' : 'lane-bar'}
              data-testid="lane-bar"
              style={{ gridColumn: `${span.from + 2} / span ${length}`, gridRow: 2 }}
              onClick={() => openSound(span.slideId)}
              title={`${name}: slide ${span.from + 1}${length > 1 ? ` to ${span.to + 1}` : ''}. Click to edit it in Sound.`}
            >
              <span className="lane-note" aria-hidden>
                ♪
              </span>
              <span className="lane-name">{name}</span>
            </button>
          );
        })}
      </div>
      <p className="hint lane-hint">
        {spans.length === 0 ? (
          <>
            No music yet. Choose a slide and{' '}
            <button
              className="link"
              onClick={() => useEditorUi.setState({ rightTab: 'sound' })}
              data-testid="lane-add-music"
            >
              add a song in Sound
            </button>
            .
          </>
        ) : (
          'Played in slide order. A song starts on its slide, and carries on to later slides when it is set to keep playing.'
        )}
      </p>
    </div>
  );
}

// Matches emoji sequences (regional flags, keycaps, pictographs with modifiers/VS/tags/ZWJ chains)
// so they can be rendered outside `background-clip: text` gradients in native color.
const EMOJI_SEQUENCE_REGEX =
  /(\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\uFE0F|\uFE0E|[\u{E0020}-\u{E007F}])*(?:\u200D\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\uFE0F|\uFE0E|[\u{E0020}-\u{E007F}])*)*)/gu;

interface GradientTextProps {
  text: string;
  gradientClassName?: string;
}

/**
 * Renders text with a CSS gradient utility while keeping emoji sequences outside
 * `bg-clip-text text-transparent` so browsers draw native full-color emojis instead
 * of white/gradient silhouettes.
 */
export const GradientText = ({
  text,
  gradientClassName = 'text-gradient',
}: GradientTextProps) => {
  const parts = text.split(EMOJI_SEQUENCE_REGEX);

  return (
    <>
      {parts.map((part, index) => {
        if (!part) return null;

        if (index % 2 === 1) {
          return (
            <span
              key={index}
              className="text-white font-normal"
              style={{
                fontFamily: "'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif",
              }}
            >
              {part}
            </span>
          );
        }

        return (
          <span key={index} className={gradientClassName}>
            {part}
          </span>
        );
      })}
    </>
  );
};

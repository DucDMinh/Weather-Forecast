import Svg, { Path } from 'react-native-svg';

// 10×12 rain drop drawn in SVG (lucide is ESM and not needed for one shape).
export function RainDrop({ color }: { color: string }) {
  return (
    <Svg width={10} height={12} viewBox="0 0 10 12">
      <Path fill={color} d="M5 0 C5 0 0 5.6 0 8 A5 4 0 0 0 10 8 C10 5.6 5 0 5 0 Z" />
    </Svg>
  );
}

/* global jest */
// expo-blur renders a native view that Jest cannot host. This stub keeps the BlurView props
// (tint, intensity, blurMethod, blurTarget, testID) observable so GlassSurface tests cover the
// blur and fallback branches without touching the real native module.
jest.mock('expo-blur', () => {
  const React = require('react');
  const { View } = require('react-native');
  const BlurView = (props) => React.createElement(View, props);
  return { __esModule: true, BlurView, BlurTargetView: View };
});

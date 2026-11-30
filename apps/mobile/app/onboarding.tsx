import { StyleSheet, Text, View } from 'react-native';

// Placeholder route; the owning task replaces this screen.
export default function OnboardingScreen() {
  return (
    <View style={styles.container}>
      <Text>Onboarding</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

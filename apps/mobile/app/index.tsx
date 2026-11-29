import { Link } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

// Placeholder boot screen. The startup gate (onboarding vs Home) replaces this
// in a later task; for now it links every demo route for manual smoke tests.
const DEMO_ROUTES = [
  '/onboarding',
  '/(drawer)',
  '/hourly',
  '/daily',
  '/locations',
  '/add-location',
  '/settings',
] as const;

export default function IndexScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Weather</Text>
      {DEMO_ROUTES.map((href) => (
        <Link key={href} href={href} style={styles.link}>
          {href}
        </Link>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  title: { fontSize: 20, fontWeight: '600' },
  link: { minHeight: 44, paddingVertical: 12, fontSize: 16 },
});

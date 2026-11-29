import { StyleSheet, Text, View } from 'react-native';

// Placeholder route; the owning task replaces this screen.
export default function LocationsScreen() {
  return (
    <View style={styles.container}>
      <Text>Locations</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

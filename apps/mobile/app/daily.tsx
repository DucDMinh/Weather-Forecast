import { StyleSheet, Text, View } from 'react-native';

// Placeholder route; the owning task replaces this screen.
export default function DailyScreen() {
  return (
    <View style={styles.container}>
      <Text>Daily</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

import { Drawer } from 'expo-router/drawer';

// Drawer menu shell (R-25). Menu content is built by the drawer task.
export default function DrawerLayout() {
  return (
    <Drawer>
      <Drawer.Screen name="index" options={{ title: 'Home' }} />
    </Drawer>
  );
}

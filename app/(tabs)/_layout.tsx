import { Tabs } from 'expo-router';
import { View, StyleSheet, Platform } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Colors } from '../../constants/design';

const ICON_SIZE = 21;

function TabIcon({
  focused,
  name,
  outline,
}: {
  focused: boolean;
  name: keyof typeof Ionicons.glyphMap;
  outline: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <View style={styles.tabItem}>
      <Ionicons name={focused ? name : outline} size={ICON_SIZE} color={focused ? Colors.white : Colors.muted} />
      {focused ? <View style={styles.activeDot} /> : <View style={styles.dotPlaceholder} />}
    </View>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: styles.tabBar,
        tabBarShowLabel: false,
        tabBarActiveTintColor: Colors.white,
        tabBarBackground: () => <View style={styles.tabBarBg} />,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} name="home-sharp" outline="home-outline" />
          ),
        }}
      />
      <Tabs.Screen
        name="nabiz"
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} name="pulse" outline="pulse-outline" />
          ),
        }}
      />
      <Tabs.Screen
        name="oyunlar"
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} name="game-controller" outline="game-controller-outline" />
          ),
        }}
      />
      <Tabs.Screen
        name="gundem"
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} name="chatbubbles" outline="chatbubbles-outline" />
          ),
        }}
      />
      <Tabs.Screen
        name="profil"
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon focused={focused} name="person" outline="person-outline" />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'transparent',
    borderTopWidth: 0,
    elevation: 0,
    shadowOpacity: 0,
    height: Platform.OS === 'ios' ? 56 : 54,
    paddingBottom: Platform.OS === 'ios' ? 20 : 8,
    paddingTop: 6,
  },
  tabBarBg: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'transparent',
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 52,
    gap: 5,
  },
  activeDot: {
    width: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: Colors.white,
  },
  dotPlaceholder: {
    width: 3,
    height: 3,
  },
});

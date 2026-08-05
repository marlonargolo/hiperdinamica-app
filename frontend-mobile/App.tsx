import { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from './src/hooks/useAuth';
import LoginScreen from './src/screens/LoginScreen';
import HomeScreen from './src/screens/HomeScreen';
import NovaVistoriaScreen from './src/screens/NovaVistoriaScreen';
import DetalheScreen from './src/screens/DetalheScreen';
import { COLORS } from './src/utils/theme';

const Stack = createNativeStackNavigator();

export default function App() {
  const { isAuthenticated, loadFromStorage } = useAuth();

  useEffect(() => { loadFromStorage(); }, []);

  return (
    <NavigationContainer>
      <StatusBar style="light" />
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!isAuthenticated ? (
          <Stack.Screen name="Login" component={LoginScreen} />
        ) : (
          <>
            <Stack.Screen name="Home" component={HomeScreen} />
            <Stack.Screen name="NovaVistoria" component={NovaVistoriaScreen}
              options={{ headerShown: false }} />
            <Stack.Screen name="Detalhe" component={DetalheScreen}
              options={{ headerShown: true, title: 'Detalhe da Vistoria', headerStyle: { backgroundColor: COLORS.primary }, headerTintColor: '#fff', headerTitleStyle: { fontWeight: '700' } }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

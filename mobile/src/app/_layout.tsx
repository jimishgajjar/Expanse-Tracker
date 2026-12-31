import { useEffect, useState } from "react";
import { Alert, Linking } from "react-native";
import { Text } from "@/components/text";
import { Stack, useRouter } from "expo-router";
import { usePeriod } from "@/lib/period";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { DeviceDrafts } from "@/components/device-drafts";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { AppProvider } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { listenForHouseholdTaps } from "@/lib/push";
import { Splash } from "@/components/splash";
import { AuthError, AuthScreen } from "@/components/auth-screen";
import { Button } from "@/components/ui";
import { colors, isDark } from "@/lib/theme";
import { useFonts } from "expo-font";
import { Figtree_400Regular } from "@expo-google-fonts/figtree/400Regular";
import { Figtree_500Medium } from "@expo-google-fonts/figtree/500Medium";
import { Figtree_600SemiBold } from "@expo-google-fonts/figtree/600SemiBold";
import { Figtree_700Bold } from "@expo-google-fonts/figtree/700Bold";

// Hold the native splash until React paints, then hand off to the in-app splash.
SplashScreen.preventAutoHideAsync().catch(() => {});

function Root() {
  const { hydrated, locked, deviceLocked, offlineScope, unlockPhone, error, token, viewKey, activeWorkspaceId, workspaces, switchTracker, signOut, verify } = useAuth();
  const [openDrafts,setOpenDrafts]=useState(false);
  const [unlockError,setUnlockError]=useState("");
  const [prompting,setPrompting]=useState(false);
  const router=useRouter();
  useEffect(() => {
    if (locked || !viewKey || !activeWorkspaceId) return;
    return listenForHouseholdTaps(async (link,workspace)=>{
      const current=useAuth.getState();
      if(current.locked || current.viewKey!==viewKey) throw Error("Reopen the tracker.");
      const url=new URL(link), tab=url.searchParams.get("tab");
      if (tab!=="settings" && workspace && workspace!==current.activeWorkspaceId) {
        Alert.alert("Choose the matching tracker","Switch trackers in Settings to review this notification.");
        throw Error("Notification belongs to another tracker.");
      }
      if(!workspace && tab!=="settings" && !url.searchParams.has("thread")) {
        router.navigate("/settings");
        return;
      }
      if (url.pathname==="/email-inbox") router.navigate("/card-emails");
      else if (!tab) router.navigate("/home");
      else if (tab==="transactions" && !url.searchParams.has("thread")) router.navigate("/activity");
      else if (tab==="cards") router.navigate("/cards");
      else if (tab==="goals") router.navigate("/goals");
      else if (tab==="planning") router.navigate("/planning");
      else if (tab==="analytics") {
        const date=url.searchParams.get("date");
        if(date) usePeriod.getState().openMonth(date);
        router.navigate("/insights");
      } else await Linking.openURL(link);
    });
  },[locked,viewKey,activeWorkspaceId,router]);
  useEffect(()=>{if (!offlineScope) setOpenDrafts(false);},[offlineScope]);
  const offlineUntil=useAuth(s=>s.offlineUntil);
  useEffect(()=>{
    if (!offlineScope) return;
    const timeout=setTimeout(()=>{useAuth.getState().suspend();void verify();},Math.max(0,offlineUntil-Date.now()));
    return ()=>clearTimeout(timeout);
  },[offlineScope,offlineUntil,verify]);

  useEffect(() => {
    // Drop the native splash on the first frame — the in-app <Splash/> (same
    // mark on green) takes over instantly, so there's never a blank flash.
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  if (!hydrated) return <Splash/>;
  if (deviceLocked) return (
    <AuthScreen locked title="Tracker locked" sub="Use your phone’s unlock method to continue.">
      <AuthError>{unlockError}</AuthError>
      <Button title="Unlock tracker" icon="unlock" busy={prompting} onPress={()=>{setPrompting(true);setUnlockError("");
        void unlockPhone().catch(e=>setUnlockError(e.message)).finally(()=>setPrompting(false));}}/>
      <Button title="Sign out" kind="outline" onPress={()=>void signOut()}/>
    </AuthScreen>
  );
  if (locked && !error) return <Splash />;
  if (offlineScope && openDrafts) return <DeviceDrafts key={offlineScope.workspace} scope={offlineScope} accounts={[]} offline onClose={()=>setOpenDrafts(false)}/>;
  if (error || (token && !activeWorkspaceId)) return (
    <AuthScreen title={error ? "Can’t open your tracker" : "Choose a tracker"} sub={error ?? "Choose a tracker you still have access to."}>
      {error && !offlineScope ? <Text style={{ color: colors.inkSoft, fontSize: 14, lineHeight: 20 }}>Offline capture requires phone lock and a recent online check of your editing access.</Text> : null}
      {error ? <Button title="Check access again" onPress={() => void (token ? verify() : useAuth.getState().hydrate())} />
        : workspaces.map(w => <Button key={w.id} title={w.name} kind="soft" onPress={() => void switchTracker(w.id).catch(() => verify())} />)}
      {offlineScope ? <Button title="Open offline drafts" kind="soft" onPress={()=>setOpenDrafts(true)}/> : null}
      <Button title="Sign out" kind="outline" onPress={() => void signOut()} />
    </AuthScreen>
  );
  return (
    <>
      <Stack key={viewKey ?? "signed-out"} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Protected guard={!!token && !!viewKey && !!activeWorkspaceId}>
          <Stack.Screen name="add" options={{ presentation: "modal" }} />
          {["(tabs)","device-drafts","account-form","account/[id]","cards","card-form","card-pay","card-bill","card-emails","email-review","categories","category-form","category/[id]",
            "change-password","explore","goal-form","goals","members","planning","recurring-form","settings","split","subscriptions","tag/[id]"]
            .map(name=><Stack.Screen key={name} name={name}/>)}
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  // The website's typeface. If they fail to load the app still opens, in the phone's own font.
  const [loaded, failed] = useFonts({ Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold });
  if (!loaded && !failed) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppProvider>
          <StatusBar style={isDark ? "light" : "dark"} />
          <Root />
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

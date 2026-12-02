import { Column, Host, Text as ExpoUIText } from "@expo/ui";
import { useQuery } from "@tanstack/react-query";
import { ScrollView, View, StyleSheet } from "react-native";

import { Container } from "@/components/container";
import { NAV_THEME } from "@/lib/constants";
import { useColorScheme } from "@/lib/use-color-scheme";
import { trpc } from "@/utils/trpc";

export default function StaysTab() {
  const { colorScheme } = useColorScheme();
  const theme = colorScheme === "dark" ? NAV_THEME.dark : NAV_THEME.light;
  const staysQuery = useQuery(trpc.tenant.stays.queryOptions());
  const stays = staysQuery.data ?? [];

  return (
    <Container>
      <ScrollView style={styles.scrollView}>
        <View style={styles.content}>
          <Host matchContents={{ vertical: true }}>
            <Column spacing={12}>
              <ExpoUIText textStyle={{ color: theme.text, fontSize: 24, fontWeight: "bold" }}>
                My Stays
              </ExpoUIText>
              <ExpoUIText textStyle={{ color: theme.text, fontSize: 14 }} style={{ opacity: 0.7 }}>
                {staysQuery.isLoading
                  ? "Loading stays..."
                  : stays.length === 0
                    ? "Sign in with your resident phone/email to view your stay."
                    : `${stays.length} stay(s) linked`}
              </ExpoUIText>
              {stays.map((stay) => (
                <Column key={stay.id} spacing={4}>
                  <ExpoUIText textStyle={{ color: theme.text, fontSize: 16, fontWeight: "600" }}>
                    {stay.property?.name ?? "PG Stay"}
                  </ExpoUIText>
                  <ExpoUIText
                    textStyle={{ color: theme.text, fontSize: 13 }}
                    style={{ opacity: 0.75 }}
                  >
                    {`Status: ${stay.status} · ₹${stay.monthlyRent}/mo`}
                  </ExpoUIText>
                </Column>
              ))}
            </Column>
          </Host>
        </View>
      </ScrollView>
    </Container>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    flex: 1,
    padding: 16,
  },
  content: {
    paddingVertical: 16,
  },
});

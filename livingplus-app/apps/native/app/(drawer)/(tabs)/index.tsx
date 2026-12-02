import { Column, Host, Text as ExpoUIText } from "@expo/ui";
import { useQuery } from "@tanstack/react-query";
import { ScrollView, View, StyleSheet } from "react-native";

import { Container } from "@/components/container";
import { NAV_THEME } from "@/lib/constants";
import { useColorScheme } from "@/lib/use-color-scheme";
import { trpc } from "@/utils/trpc";

export default function DiscoverTab() {
  const { colorScheme } = useColorScheme();
  const theme = colorScheme === "dark" ? NAV_THEME.dark : NAV_THEME.light;
  const propertiesQuery = useQuery(trpc.public.properties.queryOptions());
  const properties = propertiesQuery.data ?? [];

  return (
    <Container>
      <ScrollView style={styles.scrollView}>
        <View style={styles.content}>
          <Host matchContents={{ vertical: true }}>
            <Column spacing={12}>
              <ExpoUIText textStyle={{ color: theme.text, fontSize: 24, fontWeight: "bold" }}>
                Discover PGs
              </ExpoUIText>
              <ExpoUIText textStyle={{ color: theme.text, fontSize: 14 }} style={{ opacity: 0.7 }}>
                {propertiesQuery.isLoading
                  ? "Loading properties..."
                  : `${properties.length} verified properties available`}
              </ExpoUIText>
              {properties.map((pg) => (
                <Column key={pg.id} spacing={4}>
                  <ExpoUIText textStyle={{ color: theme.text, fontSize: 16, fontWeight: "600" }}>
                    {pg.name}
                  </ExpoUIText>
                  <ExpoUIText
                    textStyle={{ color: theme.text, fontSize: 13 }}
                    style={{ opacity: 0.75 }}
                  >
                    {`${pg.locality}, ${pg.city} · ${pg.availableBeds}/${pg.totalBeds} beds free${pg.startingRent !== null ? ` · ₹${pg.startingRent}/mo` : ""}`}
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

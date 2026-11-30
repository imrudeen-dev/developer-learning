import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Modal, ScrollView, TouchableOpacity, View } from "react-native";
import { useAppPreferences } from "../lib/app-preferences";
import { formatTimeAgo } from "../lib/listings";
import type { ListingMetrics } from "../lib/marketplace";
import { supabase } from "../lib/supabase";
import { AppText as Text } from "./app-text";

interface ActivityEntry {
  viewer_id?: string;
  user_id?: string;
  full_name: string;
  city: string;
  viewed_at?: string;
  liked_at?: string;
}

export function ListingInsightsModal({
  visible,
  onClose,
  listingId,
  listingTitle,
  metrics,
}: {
  visible: boolean;
  onClose: () => void;
  listingId: string;
  listingTitle: string;
  metrics: ListingMetrics | null;
}) {
  const router = useRouter();
  const { theme } = useAppPreferences();
  const [tab, setTab] = useState<"views" | "likes">("views");
  const [loading, setLoading] = useState(false);
  const [views, setViews] = useState<ActivityEntry[]>([]);
  const [likes, setLikes] = useState<ActivityEntry[]>([]);

  useEffect(() => {
    if (!visible || !listingId) return;
    let active = true;
    setLoading(true);
    setViews([]);
    setLikes([]);
    supabase
      .rpc("get_listing_activity_details", { p_listing_id: listingId })
      .then(({ data, error }) => {
        if (error) throw error;
        if (!active) return;
        if (data && typeof data === "object") {
          const payload = data as { can_view_identities?: boolean; views?: ActivityEntry[]; likes?: ActivityEntry[] };
          setViews(payload.can_view_identities ? payload.views ?? [] : []);
          setLikes(payload.can_view_identities ? payload.likes ?? [] : []);
        }
      })
      .catch((error) => {
        if (!active) return;
        console.warn('[Becho] Could not load listing activity details:', error);
        setViews([]);
        setLikes([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [visible, listingId]);

  const activeList = tab === "views" ? views : likes;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.72)" }}>
        <View
          style={{
            maxHeight: "84%",
            backgroundColor: theme.surface,
            borderTopLeftRadius: 16,
            borderTopRightRadius: 16,
            borderTopWidth: 1,
            borderColor: theme.border,
            padding: 22,
          }}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={{ color: theme.primary, fontSize: 9, fontWeight: "900", letterSpacing: 1, textTransform: "uppercase" }}>
                Listing activity
              </Text>
              <Text numberOfLines={1} style={{ color: theme.text, fontSize: 16, fontWeight: "800", marginTop: 4 }}>
                {listingTitle}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={{ width: 34, height: 34, borderRadius: 8, backgroundColor: theme.background, alignItems: "center", justifyContent: "center" }}
            >
              <Ionicons name="close" size={20} color={theme.text} />
            </TouchableOpacity>
          </View>

          {/* Interactive Filter Tabs */}
          <View style={{ flexDirection: "row", gap: 8, marginBottom: 14 }}>
            <TouchableOpacity
              onPress={() => setTab("views")}
              style={{
                flex: 1,
                paddingVertical: 10,
                borderRadius: 8,
                alignItems: "center",
                backgroundColor: tab === "views" ? `${theme.primary}24` : theme.background,
                borderWidth: 1,
                borderColor: tab === "views" ? theme.primary : theme.border,
              }}
            >
              <Text style={{ color: tab === "views" ? theme.primary : theme.muted, fontSize: 11, fontWeight: "800" }}>
                Views ({metrics?.view_count ?? views.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setTab("likes")}
              style={{
                flex: 1,
                paddingVertical: 10,
                borderRadius: 8,
                alignItems: "center",
                backgroundColor: tab === "likes" ? "rgba(244, 63, 94, 0.18)" : theme.background,
                borderWidth: 1,
                borderColor: tab === "likes" ? "#f43f5e" : theme.border,
              }}
            >
              <Text style={{ color: tab === "likes" ? "#fb7185" : theme.muted, fontSize: 11, fontWeight: "800" }}>
                Favorites ({metrics?.like_count ?? likes.length})
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={{ maxHeight: 320, marginBottom: 14 }}>
            {loading ? (
              <ActivityIndicator color={theme.primary} style={{ paddingVertical: 30 }} />
            ) : activeList.length === 0 ? (
              <View style={{ padding: 22, borderRadius: 10, backgroundColor: theme.background, alignItems: "center" }}>
                <Text style={{ color: theme.muted, fontSize: 12 }}>
                  No recorded {tab === "views" ? "views" : "favorites"} yet for this listing.
                </Text>
              </View>
            ) : (
              activeList.map((entry, idx) => {
                const timestamp = entry.viewed_at || entry.liked_at || new Date().toISOString();
                return (
                  <View
                    key={idx}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: 12,
                      borderRadius: 10,
                      backgroundColor: theme.background,
                      borderWidth: 1,
                      borderColor: theme.border,
                      marginBottom: 8,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
                      <View
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 9,
                          backgroundColor: `${theme.primary}22`,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Text style={{ color: theme.primary, fontWeight: "900", fontSize: 14 }}>
                          {entry.full_name.slice(0, 1).toUpperCase()}
                        </Text>
                      </View>
                      <View style={{ marginLeft: 10, flex: 1 }}>
                        <Text style={{ color: theme.text, fontSize: 13, fontWeight: "700" }}>{entry.full_name}</Text>
                        <Text style={{ color: theme.muted, fontSize: 11, marginTop: 2 }}>
                          Where: {entry.city} • What: {tab === "views" ? "Viewed Ad" : "Saved to Favorites"}
                        </Text>
                      </View>
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={{ color: theme.primary, fontSize: 11, fontWeight: "700" }}>
                        {formatTimeAgo(timestamp)}
                      </Text>
                      <Text style={{ color: theme.muted, fontSize: 9, marginTop: 2 }}>
                        {new Date(timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </Text>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>

          <TouchableOpacity
            onPress={() => {
              onClose();
              router.push(`/listing/${listingId}`);
            }}
            style={{
              backgroundColor: theme.primary,
              paddingVertical: 14,
              borderRadius: 14,
              alignItems: "center",
              flexDirection: "row",
              justifyContent: "center",
              gap: 8,
            }}
          >
            <Ionicons name="open-outline" size={17} color="#052e16" />
            <Text style={{ color: "#052e16", fontSize: 13, fontWeight: "900" }}>Open Full Listing Page</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

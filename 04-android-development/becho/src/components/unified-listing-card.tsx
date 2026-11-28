import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { Image, TouchableOpacity, View } from "react-native";
import { useAppPreferences } from "../lib/app-preferences";
import { formatListingPrice, formatTimeAgo, type Listing } from "../lib/listings";
import type { ListingMetrics } from "../lib/marketplace";
import { AppText as Text } from "./app-text";

interface UnifiedListingCardProps {
  listing: Listing;
  metrics?: ListingMetrics;
  isLiked?: boolean;
  isSaved?: boolean;
  onToggleLike?: () => void;
  onToggleSave?: () => void;
  onOpenInsights?: () => void;
  badgeText?: string;
}

export function UnifiedListingCard({
  listing,
  metrics,
  isLiked,
  isSaved,
  onToggleLike,
  onToggleSave,
  onOpenInsights,
  badgeText,
}: UnifiedListingCardProps) {
  const router = useRouter();
  const { theme } = useAppPreferences();
  const cover = listing.images?.[0];

  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onPress={() => router.push(`/listing/${listing.id}`)}
      style={{
        backgroundColor: theme.surface,
        borderColor: theme.border,
        borderWidth: 1,
        borderRadius: 22,
        overflow: "hidden",
        marginBottom: 14,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.25,
        shadowRadius: 16,
        elevation: 5,
      }}
    >
      {/* Image Header with Floating Glass Badges */}
      <View style={{ height: 178, backgroundColor: theme.background, position: "relative" }}>
        {cover ? (
          <Image source={{ uri: cover }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
        ) : (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="image-outline" size={34} color={theme.muted} />
          </View>
        )}

        {/* Top Row: For Sale Pill + Save/Like Shortcut Keys */}
        <View
          style={{
            position: "absolute",
            top: 10,
            left: 10,
            right: 10,
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <View
            style={{
              backgroundColor: listing.status === "SOLD" ? "#ef4444" : theme.primary,
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: 999,
            }}
          >
            <Text style={{ color: listing.status === "SOLD" ? "#fff" : "#052e16", fontSize: 10, fontWeight: "900" }}>
              {badgeText || (listing.status === "SOLD" ? "SOLD" : "FOR SALE")}
            </Text>
          </View>

          <View style={{ flexDirection: "row", gap: 6 }}>
            {onToggleLike && (
              <TouchableOpacity
                onPress={onToggleLike}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: "rgba(9, 13, 22, 0.72)",
                  alignItems: "center",
                  justifyContent: "center",
                  borderWidth: 1,
                  borderColor: "rgba(255,255,255,0.14)",
                }}
              >
                <Ionicons name={isLiked ? "heart" : "heart-outline"} size={16} color={isLiked ? "#f43f5e" : "#fff"} />
              </TouchableOpacity>
            )}
            {onToggleSave && (
              <TouchableOpacity
                onPress={onToggleSave}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: "rgba(9, 13, 22, 0.72)",
                  alignItems: "center",
                  justifyContent: "center",
                  borderWidth: 1,
                  borderColor: "rgba(255,255,255,0.14)",
                }}
              >
                <Ionicons name={isSaved ? "bookmark" : "bookmark-outline"} size={16} color={isSaved ? theme.primary : "#fff"} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Bottom Category & Verified Pill */}
        <View
          style={{
            position: "absolute",
            bottom: 10,
            left: 10,
            flexDirection: "row",
            gap: 6,
          }}
        >
          <View
            style={{
              backgroundColor: "rgba(9, 13, 22, 0.78)",
              paddingHorizontal: 9,
              paddingVertical: 3,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.12)",
            }}
          >
            <Text style={{ color: "#e2e8f0", fontSize: 10, fontWeight: "700" }}>{listing.category}</Text>
          </View>
          {metrics?.is_verified && (
            <View
              style={{
                backgroundColor: "rgba(34, 197, 94, 0.9)",
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 999,
                flexDirection: "row",
                alignItems: "center",
                gap: 3,
              }}
            >
              <Ionicons name="shield-checkmark" size={11} color="#052e16" />
              <Text style={{ color: "#052e16", fontSize: 10, fontWeight: "800" }}>Verified</Text>
            </View>
          )}
        </View>
      </View>

      {/* Card Body with Perfect Padding */}
      <View style={{ padding: 14 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ color: theme.primary, fontSize: 18, fontWeight: "900" }}>
            {formatListingPrice(listing)}
          </Text>
          <Text style={{ color: theme.muted, fontSize: 11 }}>{formatTimeAgo(listing.created_at)}</Text>
        </View>

        <Text
          numberOfLines={1}
          style={{ color: theme.text, fontSize: 15, fontWeight: "700", marginTop: 4 }}
        >
          {listing.title}
        </Text>

        <View style={{ flexDirection: "row", alignItems: "center", marginTop: 6 }}>
          <Ionicons name="location-outline" size={13} color={theme.primary} />
          <Text numberOfLines={1} style={{ color: theme.muted, fontSize: 12, marginLeft: 4, flex: 1 }}>
            {listing.locality ? `${listing.locality}, ${listing.city}` : listing.city}
          </Text>
        </View>

        {/* Interactive Telemetry Strip (Opens Full Who/What/When/Where Breakdown) */}
        <TouchableOpacity
          onPress={onOpenInsights || (() => router.push(`/listing/${listing.id}`))}
          style={{
            marginTop: 12,
            paddingTop: 10,
            borderTopWidth: 1,
            borderTopColor: theme.border,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Ionicons name="eye-outline" size={14} color={theme.primary} />
              <Text style={{ color: theme.text, fontSize: 11, fontWeight: "700" }}>
                {metrics?.view_count ?? 0}
              </Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Ionicons name="heart" size={13} color="#f43f5e" />
              <Text style={{ color: theme.text, fontSize: 11, fontWeight: "700" }}>
                {metrics?.like_count ?? 0}
              </Text>
            </View>
            {Boolean(metrics?.review_count) && (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                <Ionicons name="star" size={13} color="#fbbf24" />
                <Text style={{ color: theme.text, fontSize: 11, fontWeight: "700" }}>
                  {metrics?.average_rating.toFixed(1)}
                </Text>
              </View>
            )}
          </View>

          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Text style={{ color: theme.primary, fontSize: 11, fontWeight: "700" }}>Activity Details</Text>
            <Ionicons name="chevron-forward" size={13} color={theme.primary} />
          </View>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

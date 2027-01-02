import React, { useCallback, useEffect, useState } from "react";
import { AppState, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  checkAlertPermissions,
  enablePreciseTiming,
  openAlertSettings,
  requestNotificationPermission,
} from "./alerts";
import {
  checkOverlayPermission,
  requestOverlayPermission,
} from "./FloatingTimer";
import {
  Button,
  IconButton,
  s,
  blue,
  color,
  size,
  space,
  radius,
} from "./ui";

export type AppPermissions = {
  ready: boolean;
  notifications: boolean;
  exactAlarms: boolean;
  overlay: boolean;
  floatingEnabled: boolean;
  missingCount: number;
  refresh: () => Promise<void>;
  allowNotifications: () => Promise<void>;
  allowExactAlarms: () => Promise<void>;
  allowOverlay: () => Promise<void>;
};

export function useAppPermissions(floatingEnabled: boolean): AppPermissions {
  const [state, setState] = useState({
    ready: false,
    notifications: true,
    exactAlarms: true,
    overlay: true,
  });
  const mounted = React.useRef(true);

  const refresh = useCallback(async () => {
    const [alerts, canOverlay] = await Promise.all([
      checkAlertPermissions(),
      floatingEnabled ? checkOverlayPermission() : Promise.resolve(true),
    ]);
    if (!mounted.current) return;
    setState((prev) =>
      prev.ready &&
      prev.notifications === alerts.notifications &&
      prev.exactAlarms === alerts.exactAlarms &&
      prev.overlay === canOverlay
        ? prev
        : {
            ready: true,
            notifications: alerts.notifications,
            exactAlarms: alerts.exactAlarms,
            overlay: canOverlay,
          },
    );
  }, [floatingEnabled]);

  useEffect(() => {
    mounted.current = true;
    void refresh();
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") void refresh();
    });
    return () => {
      mounted.current = false;
      sub.remove();
    };
  }, [refresh]);

  const allowNotifications = useCallback(async () => {
    await requestNotificationPermission();
    await refresh();
  }, [refresh]);

  const allowExactAlarms = useCallback(async () => {
    await enablePreciseTiming(true);
    await refresh();
  }, [refresh]);

  const allowOverlay = useCallback(async () => {
    await requestOverlayPermission();
    await refresh();
  }, [refresh]);

  const missingCount = !state.ready
    ? 0
    : (!state.notifications ? 1 : 0) +
      (!state.exactAlarms ? 1 : 0) +
      (floatingEnabled && !state.overlay ? 1 : 0);

  return {
    ready: state.ready,
    notifications: state.notifications,
    exactAlarms: state.exactAlarms,
    overlay: state.overlay,
    floatingEnabled,
    missingCount,
    refresh,
    allowNotifications,
    allowExactAlarms,
    allowOverlay,
  };
}

function StatusPill({ allowed }: { allowed: boolean }) {
  return (
    <View
      style={{
        borderRadius: radius.pill,
        paddingHorizontal: space.sm,
        paddingVertical: 2,
        backgroundColor: allowed ? color.successTint : color.tint,
      }}
    >
      <Text
        style={{
          fontSize: size.micro,
          fontWeight: "700",
          color: allowed ? color.success : blue,
        }}
      >
        {allowed ? "Allowed" : "Needed"}
      </Text>
    </View>
  );
}

type NudgeItem = {
  key: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  title: string;
  detail: string;
  action: () => Promise<void>;
};

export function PermissionNudge({
  permissions,
  dismissed,
  dismiss,
}: {
  permissions: AppPermissions;
  dismissed: boolean;
  dismiss: () => void;
}) {
  if (!permissions.ready || dismissed) return null;
  const items: NudgeItem[] = [];
  if (!permissions.notifications)
    items.push({
      key: "notifications",
      icon: "notifications-outline",
      title: "Notifications",
      detail: "Rest and interval completion alerts",
      action: permissions.allowNotifications,
    });
  if (!permissions.exactAlarms)
    items.push({
      key: "exactAlarms",
      icon: "alarm-outline",
      title: "Alarms & reminders",
      detail: "Ring on time while the screen is locked",
      action: permissions.allowExactAlarms,
    });
  if (permissions.floatingEnabled && !permissions.overlay)
    items.push({
      key: "overlay",
      icon: "layers-outline",
      title: "Display over other apps",
      detail: "Show floating workout clock over other apps",
      action: permissions.allowOverlay,
    });
  if (!items.length) return null;

  return (
    <View
      style={{
        backgroundColor: color.tint,
        borderRadius: radius.group,
        padding: space.md,
        borderWidth: 1,
        borderColor: color.cardBorder,
        gap: space.sm,
      }}
    >
      <View style={[s.row, { justifyContent: "space-between" }]}>
        <View style={[s.row, { flex: 1, gap: space.xs }]}>
          <Ionicons
            accessible={false}
            name="shield-checkmark-outline"
            size={18}
            color={blue}
          />
          <Text style={[s.item, { flex: 1 }]}>
            {items.length === 1
              ? "Permission needed"
              : "Allow workout permissions"}
          </Text>
        </View>
        <IconButton
          icon="close"
          accessibilityLabel="Dismiss permissions reminder"
          onPress={dismiss}
        />
      </View>
      {items.map((item) => (
        <View
          key={item.key}
          style={[
            s.row,
            {
              justifyContent: "space-between",
              backgroundColor: color.surface,
              borderRadius: radius.medium,
              paddingVertical: space.xs,
              paddingHorizontal: space.sm,
              gap: space.sm,
            },
          ]}
        >
          <Ionicons
            accessible={false}
            name={item.icon}
            size={19}
            color={blue}
          />
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={[s.item, { fontSize: size.secondary }]}>
              {item.title}
            </Text>
            <Text style={s.meta}>{item.detail}</Text>
          </View>
          <Button
            compact
            tone="primary"
            label="Allow"
            hint={"Allow " + item.title}
            onPress={() => void item.action()}
          />
        </View>
      ))}
    </View>
  );
}

export function PermissionSettings({
  permissions,
}: {
  permissions: AppPermissions;
}) {
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ gap: space.xs }}>
        <View style={[s.row, { justifyContent: "space-between" }]}>
          <Text style={s.item}>Notifications</Text>
          {permissions.ready && (
            <StatusPill allowed={permissions.notifications} />
          )}
        </View>
        <Text style={s.meta}>
          Sound and vibration for intervals and rest timers.
        </Text>
        <View style={s.row}>
          {permissions.ready && !permissions.notifications ? (
            <Button
              fill
              compact
              tone="primary"
              icon="notifications-outline"
              label="Allow notifications"
              onPress={() => void permissions.allowNotifications()}
            />
          ) : (
            <Button
              fill
              compact
              icon="notifications-outline"
              label="Notification settings"
              onPress={() => void openAlertSettings()}
            />
          )}
        </View>
      </View>
      <View style={s.divider} />
      <View style={{ gap: space.xs }}>
        <View style={[s.row, { justifyContent: "space-between" }]}>
          <Text style={s.item}>Alarms & reminders</Text>
          {permissions.ready && (
            <StatusPill allowed={permissions.exactAlarms} />
          )}
        </View>
        <Text style={s.meta}>
          Exact rest and interval alerts while the screen is locked.
        </Text>
        <View style={s.row}>
          <Button
            fill
            compact
            tone={
              permissions.ready && !permissions.exactAlarms ? "primary" : "soft"
            }
            icon="alarm-outline"
            label={
              permissions.ready && !permissions.exactAlarms
                ? "Allow precise timing"
                : "Precise timing settings"
            }
            onPress={() => void permissions.allowExactAlarms()}
          />
        </View>
      </View>
    </View>
  );
}

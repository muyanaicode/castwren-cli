function tierLabel(tier) {
  if (tier === 'channel_a_cloud_oauth') return 'Cloud OAuth 24/7';
  if (tier === 'channel_b_local_extension') return 'Local Companion';
  if (tier === 'channel_c_waitlist') return 'Cloud Slot Waitlist';
  return String(tier || 'unknown');
}

export function formatUsd(amount) {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return '$0.00';
  return `$${num.toFixed(2)}`;
}

export function formatChannels(payload, regionFilter = null) {
  const all = Array.isArray(payload?.channels) ? payload.channels : [];
  const list = regionFilter
    ? all.filter((c) => String(c.region || '').toLowerCase() === regionFilter)
    : all;

  const lines = [
    `Castwren Core Channels (${list.length}${regionFilter ? ` ${regionFilter.toUpperCase()}` : ` / ${payload?.total ?? all.length}`})`,
    '',
  ];

  const groups = [
    ['cn', 'China Channels'],
    ['global', 'Global Channels'],
  ];

  for (const [regionKey, heading] of groups) {
    const items = list.filter((c) => c.region === regionKey);
    if (!items.length) continue;
    lines.push(`${heading} (${items.length}):`);
    for (const ch of items) {
      const id = String(ch.id || '').padEnd(15);
      const name = String(ch.displayName || ch.id).padEnd(36);
      const tier = tierLabel(ch.defaultTier).padEnd(18);
      const flags = [];
      if (ch.forceCloudOAuth) flags.push('official-only');
      if (ch.preferNativeSchedule) flags.push('native-schedule');
      if (ch.xLinkTaxSensitive) flags.push('saves-$0.20-link-tax');
      if (ch.connection?.status === 'connected') flags.push('connected');
      lines.push(`  ${id} ${name} ${tier}${flags.length ? `  [${flags.join(', ')}]` : ''}`);
    }
    lines.push('');
  }

  return `${lines.join('\n').trimEnd()}\n`;
}

export function formatPreview(payload) {
  const d = payload?.decision ?? payload;
  const lines = [
    `Channel:       ${d.channel}`,
    `Execution:     ${tierLabel(d.executionTier)} (${d.executionTier})`,
    `Badge:         ${d.badgeLabel || '-'}`,
    `Link Detected: ${d.linkDetected ? `yes (${(d.detectedUrls || []).join(', ')})` : 'no'}`,
    `Link Mode:     ${d.linkHandlingMode || 'keep'}`,
    `X Tax Saved:   ${formatUsd(d.estimatedTaxSavedUsd)}`,
    `Native Sched:  ${d.preferNativeSchedule ? 'yes' : 'no'}`,
    `Reason:        ${d.reason || '-'}`,
  ];
  if (d.transformedContent) {
    lines.push('', 'Content Preview:', `  ${String(d.transformedContent).replace(/\n/g, '\n  ')}`);
  }
  if (d.transformedFirstComment) {
    lines.push('', 'First Comment Preview:', `  ${String(d.transformedFirstComment).replace(/\n/g, '\n  ')}`);
  }
  return `${lines.join('\n')}\n`;
}

export function formatScheduledJobs(payload) {
  const jobs = Array.isArray(payload?.jobs) ? payload.jobs : [];
  const totalSaved = payload?.totalEstimatedTaxSavedUsd ?? jobs.reduce((s, j) => s + Number(j.estimatedTaxSavedUsd || 0), 0);
  const lines = [
    `Scheduled ${jobs.length} job${jobs.length === 1 ? '' : 's'} (X link-tax saved: ${formatUsd(totalSaved)})`,
    '',
  ];
  for (const j of jobs) {
    const saved = Number(j.estimatedTaxSavedUsd || 0) > 0 ? `  [saves ${formatUsd(j.estimatedTaxSavedUsd)}]` : '';
    const when = j.scheduledAt ? `  at ${j.scheduledAt}` : '  immediate';
    lines.push(`  ${j.id}  ${String(j.channel).padEnd(14)} ${String(j.status).padEnd(18)} ${tierLabel(j.executionTier)}${when}${saved}`);
    if (j.firstComment) {
      lines.push(`    first comment: ${j.firstComment}`);
    }
  }
  return `${lines.join('\n')}\n`;
}

export function formatStatus({ origin, authSource, maskedAuth, email, health, credits, creditsError, referrals, referralsError }) {
  const lines = [
    `Origin:        ${origin}`,
    `Service:       ${health?.brand || 'Castwren'} ${health?.version || ''} (${health?.ok ? 'healthy' : 'unhealthy'})`.trim(),
    `Channels:      ${health?.channelsSupported ?? 18} core channels`,
    `Auth:          ${maskedAuth ? `signed in (${authSource}, ${maskedAuth}${email ? `, ${email}` : ''})` : 'not signed in'}`,
  ];

  if (credits) {
    lines.push(
      '',
      'Plan & Credits:',
      `  Plan:        ${credits.planTier} (${credits.billingInterval}, ${credits.subscriptionStatus})`,
      `  Available:   ${credits.availableCredits} / ${credits.monthlyIncludedCredits} credits (balance ${credits.balanceCredits}, reserved ${credits.reservedCredits})`,
    );
    if (credits.trialEndsAt) {
      lines.push(`  Trial Ends:  ${credits.trialEndsAt}`);
    }
  } else if (creditsError) {
    lines.push('', `Plan & Credits: unavailable (${creditsError})`);
  }

  if (referrals) {
    lines.push(
      '',
      'Partner Referrals:',
      `  Code:        ${referrals.code}`,
      `  Link:        ${referrals.referralUrl}`,
      `  Commission:  ${referrals.commissionRatePercent}% recurring`,
      `  Signups:     ${referrals.signups}  |  Conversions: ${referrals.conversions}`,
      `  Est Monthly: ${formatUsd(referrals.estimatedMonthlyUsd)}  |  Pending Payout: ${formatUsd(referrals.pendingPayoutUsd)}`,
    );
  } else if (referralsError) {
    lines.push('', `Partner Referrals: unavailable (${referralsError})`);
  }

  return `${lines.join('\n')}\n`;
}

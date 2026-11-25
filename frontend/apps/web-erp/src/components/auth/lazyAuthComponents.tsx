"use client";

import dynamic from "next/dynamic";
import { PostLoginPreviewSkeleton } from "./skeletons/FeedbackSkeletons";
import { TwoFactorChallengeSkeleton, TwoFactorSetupSkeleton } from "./skeletons/MfaSkeletons";
import { ForgotPasswordSkeleton, StaffIdSignInSkeleton } from "./skeletons/SignInSkeletons";

export const StaffIdSignInForm = dynamic(
  () => import("./forms/StaffIdSignInForm").then((mod) => mod.StaffIdSignInForm),
  { loading: () => <StaffIdSignInSkeleton /> },
);

export const ForgotPasswordForm = dynamic(
  () => import("./forms/ForgotPasswordForm").then((mod) => mod.ForgotPasswordForm),
  { loading: () => <ForgotPasswordSkeleton /> },
);

export const TwoFactorChallenge = dynamic(
  () => import("./mfa/TwoFactorChallenge").then((mod) => mod.TwoFactorChallenge),
  { loading: () => <TwoFactorChallengeSkeleton /> },
);

export const TwoFactorSetupCard = dynamic(
  () => import("./mfa/TwoFactorSetupCard").then((mod) => mod.TwoFactorSetupCard),
  { loading: () => <TwoFactorSetupSkeleton /> },
);

export const PostLoginPreviewCard = dynamic(
  () => import("./feedback/PostLoginPreviewCard").then((mod) => mod.PostLoginPreviewCard),
  { loading: () => <PostLoginPreviewSkeleton /> },
);

export const AuthPreviewBar = dynamic(
  () => import("./feedback/AuthPreviewBar").then((mod) => mod.AuthPreviewBar),
  { ssr: false },
);

export const preloadStaffIdForm = () => {
  if (typeof window !== "undefined") {
    void import("./forms/StaffIdSignInForm");
  }
};


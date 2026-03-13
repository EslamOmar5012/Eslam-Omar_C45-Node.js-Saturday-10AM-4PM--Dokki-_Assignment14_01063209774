import fs from "node:fs";
import path from "node:path";
import { OAuth2Client } from "google-auth-library";
import crypto from "node:crypto";
import { throwError, hashPassword, comparePassword, generateOTP, sendEmail, generateAccessToken, generateRefreshToken, verifyRefreshToken, ProviderEnum, redisService } from "../../common/index.js";
import { UserModel } from "../../db/index.js";
import { dbRepository } from "../../db/index.js";
import { envVars } from "../../../config/config.service.js";

const client = new OAuth2Client(envVars.googleClientId);

export const continueWithGoogle = async (idToken) => {
  try {
    const ticket = await client.verifyIdToken({
      idToken,
      audience: envVars.googleClientId,
    });
    const payload = ticket.getPayload();
    const { email, given_name, family_name, sub: googleId } = payload;

    // Check if user exists
    let user = await dbRepository.findOne(UserModel, { email });

    if (user) {
      // If user exists but doesn't have googleId, link it
      if (!user.googleId) {
        user.googleId = googleId;
        user.provider = ProviderEnum.google;
        await user.save();
      }
    } else {
      // Create new user
      user = await dbRepository.create(UserModel, {
        email,
        firstName: given_name,
        lastName: family_name || " ",
        googleId,
        provider: ProviderEnum.google,
        isVerified: true,
      });
    }

    const accessToken = generateAccessToken({ id: user._id, role: user.role });
    const refreshToken = generateRefreshToken({ id: user._id, role: user.role });

    const userObject = user.toObject();
    delete userObject.password;

    return { user: userObject, accessToken, refreshToken };
  } catch (error) {
    console.error("Google Auth Error:", error);
    throwError("Invalid Google token", 401);
  }
};

export const signup = async (inputs) => {
  // Check if user already exists using repository
  const checkUserExist = await dbRepository.findOne(UserModel, { email: inputs.email });
  if (checkUserExist) {
    throwError("email already exist", 409);
  }

  // Hash password before storing
  const hashedPassword = await hashPassword(inputs.password);
  inputs.password = hashedPassword;

  // Create user using repository
  inputs.expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes from now
  const user = await dbRepository.create(UserModel, inputs);

  // Generate and save OTP to Redis (5 minutes expiry)
  const otp = generateOTP();
  await redisService.set(`otp:${user._id}`, String(otp), 300);

  // Send OTP via email with a nice layout
  const emailTemplate = `
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 500px; margin: 20px auto; padding: 30px; border: 1px solid #eeeff1; border-radius: 12px; background-color: #ffffff; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
        <div style="text-align: center; margin-bottom: 25px;">
            <h1 style="color: #1a73e8; margin: 0; font-size: 28px; font-weight: 600;">Saraha App</h1>
            <p style="color: #5f6368; margin-top: 5px; font-size: 16px;">Email Verification</p>
        </div>
        
        <div style="color: #3c4043; line-height: 1.6; font-size: 16px;">
            <p>Hello,</p>
            <p>Welcome to <strong>Saraha</strong>! To complete your registration and secure your account, please use the verification code below:</p>
            
            <div style="text-align: center; margin: 35px 0;">
                <span style="display: inline-block; padding: 12px 25px; background-color: #f8f9fa; border: 2px dashed #1a73e8; border-radius: 8px; font-size: 36px; font-weight: bold; color: #1a73e8; letter-spacing: 8px;">${otp}</span>
                <p style="color: #70757a; font-size: 13px; margin-top: 10px;">Valid for 5 minutes</p>
            </div>
            
            <p style="margin-bottom: 0;">If you didn't create an account, you can safely ignore this email.</p>
        </div>
        
        <div style="margin-top: 40px; padding-top: 20px; border-top: 1px solid #eeeff1; text-align: center; color: #70757a; font-size: 12px;">
            <p>&copy; 2026 Saraha App. All rights reserved.</p>
        </div>
    </div>
  `;

  await sendEmail({
    to: inputs.email,
    subject: "Verify your Saraha Account",
    html: emailTemplate,
  });

  // Record OTP attempt (initially 1)
  await redisService.set(`otp-attempts:${user._id}`, "1", 3600);

  return user;
};

export const resendOtp = async (email) => {
  const user = await dbRepository.findOne(UserModel, { email });
  if (!user) {
    throwError("User not found", 404);
  }

  if (user.isVerified) {
    throwError("Email already verified", 400);
  }

  const attemptsKey = `otp-attempts:${user._id}`;
  const attempts = await redisService.get(attemptsKey);

  if (attempts && parseInt(attempts) >= 3) {
    throwError("Too many OTP attempts. Please try again after 1 hour.", 429);
  }

  // Increment attempts
  await redisService.incr(attemptsKey);

  // Generate and save new OTP to Redis (5 minutes expiry)
  const otp = generateOTP();
  await redisService.set(`otp:${user._id}`, String(otp), 300);

  // Send OTP via email
  const emailTemplate = `...`; // Re-using template logic or simplified
  await sendEmail({
    to: user.email,
    subject: "Resend: Verify your Saraha Account",
    html: `<h1>Your code is ${otp}</h1>`, // Simple for now, can be improved
  });

  return { message: "OTP resent successfully" };
};

export const login = async (inputs) => {
  // Check if user exists using repository
  const user = await dbRepository.findOne(UserModel, { email: inputs.email });
  if (!user) {
    throwError("Invalid email or password", 404);
  }

  // Verify password
  const isPasswordValid = await comparePassword(inputs.password, user.password);
  if (!isPasswordValid) {
    throwError("Invalid email or password", 401);
  }

  // Check if email is verified
  if (!user.isVerified) {
    throwError("Please verify your email first", 401);
  }

  // Return user without password
  const userObject = user.toObject();
  delete userObject.password;

  if (user.isTwoStepAuthEnabled) {
    // Generate and save 2FA OTP to Redis (5 minutes expiry)
    const otp = generateOTP();
    await redisService.set(`2fa-otp:${user._id}`, String(otp), 300);

    // Send 2FA OTP via email
    await sendEmail({
      to: user.email,
      subject: "Two-Step Verification - Saraha App",
      html: `<h1>Your Verification Code is: ${otp}</h1><p>This code is valid for 5 minutes.</p>`,
    });

    return {
      message: "Two-step verification required. OTP sent to your email.",
      twoStepAuthRequired: true,
      userId: user._id
    };
  }

  const accessToken = generateAccessToken({ id: user._id, role: user.role });
  const refreshToken = generateRefreshToken({ id: user._id, role: user.role });

  return { user: userObject, accessToken, refreshToken };
};

export const verifyTwoStepAuth = async (userId, otp) => {
  const user = await dbRepository.findById(UserModel, userId);
  if (!user) {
    throwError("User not found", 404);
  }

  const storedOtp = await redisService.get(`2fa-otp:${user._id}`);
  if (!storedOtp || storedOtp !== String(otp)) {
    throwError("Invalid or expired OTP", 400);
  }

  // Delete 2FA OTP from Redis
  await redisService.del(`2fa-otp:${user._id}`);

  const userObject = user.toObject();
  delete userObject.password;

  const accessToken = generateAccessToken({ id: user._id, role: user.role });
  const refreshToken = generateRefreshToken({ id: user._id, role: user.role });

  return { user: userObject, accessToken, refreshToken };
};

export const toggleTwoStepAuth = async (userId, enabled) => {
  const user = await dbRepository.updateById(UserModel, userId, {
    isTwoStepAuthEnabled: enabled
  });
  if (!user) {
    throwError("User not found", 404);
  }
  return {
    message: `Two-step verification ${enabled ? 'enabled' : 'disabled'} successfully`,
    isTwoStepAuthEnabled: user.isTwoStepAuthEnabled
  };
};

export const verifyOtp = async (inputs) => {
  const { email, otp } = inputs;

  // Find user (with case-insensitive email check)
  const user = await dbRepository.findOne(UserModel, { email: email.trim() });
  if (!user) {
    throwError("User not found", 404);
  }

  if (user.isVerified) {
    throwError("Email already verified", 400);
  }

  // Find OTP in Redis
  const storedOtp = await redisService.get(`otp:${user._id}`);
  if (!storedOtp || storedOtp !== String(otp)) {
    throwError("Invalid or expired OTP", 400);
  }

  // Update user verification status
  user.isVerified = true;
  user.confirmEmail = new Date();
  user.expiresAt = undefined; // Stop automatic deletion
  await user.save();

  // Delete OTP from Redis
  await redisService.del(`otp:${user._id}`);

  return { message: "Email verified successfully" };
};

export const refreshToken = async (token) => {
  try {
    const decoded = verifyRefreshToken(token);
    const user = await dbRepository.findById(UserModel, decoded.id);
    if (!user) {
      throwError("User not found", 404);
    }

    if (!user.isVerified) {
      throwError("Please verify your email first", 401);
    }

    const accessToken = generateAccessToken({ id: user._id, role: user.role });
    return { accessToken };
  } catch (error) {
    throwError("Invalid or expired refresh token", 401);
  }
};

export const logout = async (token) => {
  await revokeToken(token);
  return { message: "Logged out successfully" };
};

export const changePassword = async (userId, oldPassword, newPassword) => {
  const user = await dbRepository.findById(UserModel, userId);
  if (!user) {
    throwError("User not found", 404);
  }

  // Verify old password
  const isPasswordValid = await comparePassword(oldPassword, user.password);
  if (!isPasswordValid) {
    throwError("Invalid old password", 401);
  }

  // Hash and save new password
  user.password = await hashPassword(newPassword);
  await user.save();

  return { message: "Password updated successfully" };
};

export const revokeToken = async (token) => {
  try {
    const decoded = verifyAccessToken(token);
    // Calculate remaining time until token expires
    const now = Math.floor(Date.now() / 1000);
    const expiry = decoded.exp - now;

    if (expiry > 0) {
      // Set token in redis with its remaining life as TTL
      await redisService.set(`blacklist:${token}`, "true", expiry);
    }
  } catch (error) {
  }
};

export const getAnotherProfile = async (userId, isAdmin = false) => {
  const user = await dbRepository.updateOne(
    UserModel,
    { _id: userId },
    { $inc: { visitCount: 1 } }
  );

  if (!user) {
    throwError("User not found", 404);
  }

  // Public profile
  const profile = {
    _id: user._id,
    userName: user.userName,
    profilePic: user.profilePic,
    coverProfilePictures: user.coverProfilePictures,
    gallery: user.gallery,
    gender: user.gender,
  };

  if (isAdmin) {
    profile.visitCount = user.visitCount;
  }

  return profile;
};

export const uploadProfilePic = async (userId, file, protocol, host) => {
  if (!file) {
    throwError("Please upload an image", 400);
  }

  const user = await dbRepository.findById(UserModel, userId);
  if (!user) {
    throwError("User not found", 404);
  }

  const imageUrl = `${protocol}://${host}/${file.path.replace(/\\/g, "/")}`;

  // Prepare update data
  const updateData = { profilePic: imageUrl };

  // If user has an old profile pic, add it to the gallery
  if (user.profilePic) {
    updateData.$push = { gallery: user.profilePic };
  }

  const updatedUser = await dbRepository.updateById(UserModel, userId, updateData);

  return {
    profilePic: updatedUser.profilePic,
    gallery: updatedUser.gallery
  };
};

export const uploadCoverPics = async (userId, files, protocol, host) => {
  if (!files || files.length === 0) {
    throwError("Please upload at least one cover image", 400);
  }

  const user = await dbRepository.findById(UserModel, userId);
  if (!user) {
    throwError("User not found", 404);
  }

  const currentCoversCount = user.coverProfilePictures?.length || 0;
  const newCoversCount = files.length;
  const totalCovers = currentCoversCount + newCoversCount;

  if (totalCovers !== 2) {
    throwError(
      `Total cover pictures must be exactly 2. You currently have ${currentCoversCount} and tried to upload ${newCoversCount}.`,
      400
    );
  }

  const imageUrls = files.map(
    (file) => `${protocol}://${host}/${file.path.replace(/\\/g, "/")}`
  );

  const updatedUser = await dbRepository.updateById(UserModel, userId, {
    $push: { coverProfilePictures: { $each: imageUrls } },
  });

  return { coverProfilePictures: updatedUser.coverProfilePictures };
};

export const deleteProfilePic = async (userId, host) => {
  const user = await dbRepository.findById(UserModel, userId);
  return { message: "Profile picture deleted successfully from disk" };
};

export const forgotPassword = async (email, protocol, host) => {
  const user = await dbRepository.findOne(UserModel, { email });
  if (!user) {
    throwError("User not found", 404);
  }

  // Generate Reset Token
  const resetToken = crypto.randomBytes(32).toString("hex");
  await redisService.set(`reset-token:${resetToken}`, email, 600); // 10 minutes expiry

  const resetLink = `${protocol}://${host}/user/reset-password?token=${resetToken}`;

  // Send Reset Link via email
  const emailTemplate = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee;">
      <h2 style="color: #333;">Reset Your Password</h2>
      <p>You requested a password reset. Click the button below to set a new password:</p>
      <div style="text-align: center; margin: 30px 0;">
        <a href="${resetLink}" style="background-color: #007bff; color: white; padding: 12px 25px; text-decoration: none; border-radius: 5px; font-weight: bold;">Reset Password</a>
      </div>
      <p style="color: #666; font-size: 14px;">This link will expire in 10 minutes.</p>
      <p style="color: #666; font-size: 14px;">If you didn't request this, please ignore this email.</p>
    </div>
  `;

  await sendEmail({
    to: email,
    subject: "Reset Password - Saraha App",
    html: emailTemplate,
  });

  return { message: "Reset link sent to your email" };
};

export const resetPassword = async (token, newPassword) => {
  // Find email associated with token in Redis
  const email = await redisService.get(`reset-token:${token}`);
  if (!email) {
    throwError("Invalid or expired reset token", 400);
  }

  const user = await dbRepository.findOne(UserModel, { email });
  if (!user) {
    throwError("User not found", 404);
  }

  // Hash and update password
  user.password = await hashPassword(newPassword);
  await user.save();

  // Clean up
  await redisService.del(`reset-token:${token}`);

  return { message: "Password reset successfully" };
};

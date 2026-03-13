import { successResponse, verifyAccessToken, RoleEnum } from "../../common/index.js";
import { UserModel } from "../../db/index.js";
import { dbRepository } from "../../db/index.js";
import * as userService from "./user.service.js";

export const signupController = async (req, res, next) => {
  try {
    const user = await userService.signup(req.body);
    return successResponse({
      res,
      statusCode: 201,
      message: "user created successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

export const loginController = async (req, res, next) => {
  try {
    const user = await userService.login(req.body);
    return successResponse({
      res,
      statusCode: 200,
      message: "user logged in successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

export const verifyEmailController = async (req, res, next) => {
  try {
    const result = await userService.verifyOtp(req.body);
    return successResponse({
      res,
      statusCode: 200,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
};

export const resendOtpController = async (req, res, next) => {
  try {
    const result = await userService.resendOtp(req.body.email);
    return successResponse({
      res,
      statusCode: 200,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
};

export const refreshTokenController = async (req, res, next) => {
  try {
    const result = await userService.refreshToken(req.headers.token);
    return successResponse({
      res,
      statusCode: 200,
      message: "Token refreshed successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const uploadProfilePicController = async (req, res, next) => {
  try {
    const result = await userService.uploadProfilePic(
      req.user._id,
      req.file,
      req.protocol,
      req.get("host")
    );

    return successResponse({
      res,
      statusCode: 200,
      message: "Profile picture updated successfully and old one moved to gallery",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
export const continueWithGoogleController = async (req, res, next) => {
  try {
    const result = await userService.continueWithGoogle(req.body.idToken);
    return successResponse({
      res,
      statusCode: 200,
      message: "user logged in successfully with Google",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const changePasswordController = async (req, res, next) => {
  try {
    const { oldPassword, newPassword } = req.body;
    const result = await userService.changePassword(req.user._id, oldPassword, newPassword);

    return successResponse({
      res,
      statusCode: 200,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
};

export const logoutController = async (req, res, next) => {
  try {
    const token = req.headers.authorization.split(" ")[1];
    const result = await userService.logout(token);
    return successResponse({
      res,
      statusCode: 200,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
};

export const uploadCoverPicsController = async (req, res, next) => {
  try {
    const result = await userService.uploadCoverPics(
      req.user._id,
      req.files,
      req.protocol,
      req.get("host")
    );

    return successResponse({
      res,
      statusCode: 200,
      message: "Cover pictures uploaded successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteProfilePicController = async (req, res, next) => {
  try {
    const result = await userService.deleteProfilePic(req.user._id, req.get("host"));

    return successResponse({
      res,
      statusCode: 200,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
};


export const getAnotherProfileController = async (req, res, next) => {
  try {
    // Check if requester is Admin
    let isAdmin = false;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      try {
        const token = authHeader.split(" ")[1];
        const decoded = verifyAccessToken(token);
        const requestUser = await dbRepository.findById(UserModel, decoded.id);
        if (requestUser && requestUser.role === RoleEnum.admin) {
          isAdmin = true;
        }
      } catch (err) {
        // Token invalid or expired, proceed as guest
      }
    }

    const user = await userService.getAnotherProfile(req.params.userId, isAdmin);

    return successResponse({
      res,
      statusCode: 200,
      message: "User profile fetched successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

export const verifyTwoStepAuthController = async (req, res, next) => {
  try {
    const { userId, otp } = req.body;
    const result = await userService.verifyTwoStepAuth(userId, otp);
    return successResponse({
      res,
      statusCode: 200,
      message: "Two-step verification successful",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const toggleTwoStepAuthController = async (req, res, next) => {
  try {
    const { enabled } = req.body;
    const result = await userService.toggleTwoStepAuth(req.user._id, enabled);
    return successResponse({
      res,
      statusCode: 200,
      message: result.message,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const forgotPasswordController = async (req, res, next) => {
  try {
    const { email } = req.body;
    const result = await userService.forgotPassword(email, req.protocol, req.get("host"));

    return successResponse({
      res,
      statusCode: 200,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
};

export const resetPasswordController = async (req, res, next) => {
  try {
    const { token, newPassword } = req.body;
    const result = await userService.resetPassword(token, newPassword);

    return successResponse({
      res,
      statusCode: 200,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
};

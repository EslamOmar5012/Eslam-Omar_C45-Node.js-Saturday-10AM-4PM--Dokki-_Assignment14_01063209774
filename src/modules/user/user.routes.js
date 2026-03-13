import { Router } from "express";
import * as userController from "./user.controller.js";
import { authenticate, authorize, RoleEnum, localMulter, validation, rateLimiter } from "../../common/index.js";
import { signupSchema, loginSchema, verifyEmailSchema, uploadProfilePicSchema, uploadCoverPicsSchema, getAnotherProfileSchema, changePasswordSchema, forgotPasswordSchema, resetPasswordSchema } from "./user.validation.js";

const router = Router();

router.post("/signup", validation(signupSchema), userController.signupController);
router.post("/login", validation(loginSchema), userController.loginController);
router.post("/verify-email", validation(verifyEmailSchema), userController.verifyEmailController);
router.post("/resend-otp", rateLimiter(3, 3600), userController.resendOtpController);
router.post("/google-auth", userController.continueWithGoogleController);
router.post("/refresh-token", userController.refreshTokenController);
router.post("/logout", authenticate, userController.logoutController);

// Example protected route
router.get("/profile", authenticate, (req, res) => {
    res.status(200).json({ status: "success", data: req.user });
});

router.get("/profile/:userId", validation(getAnotherProfileSchema), userController.getAnotherProfileController);

// Example admin only route
router.get("/admin-only", authenticate, authorize(RoleEnum.admin), (req, res) => {
    res.status(200).json({ status: "success", message: "Welcome Admin" });
});

router.post("/profile-image", authenticate, localMulter({ folder: "profile-images" }).single("image"), validation(uploadProfilePicSchema), userController.uploadProfilePicController);
router.delete("/profile-image", authenticate, userController.deleteProfilePicController);
router.post("/cover-images", authenticate, localMulter({ folder: "cover-images" }).array("images", 2), validation(uploadCoverPicsSchema), userController.uploadCoverPicsController);

router.patch("/toggle-2fa", authenticate, userController.toggleTwoStepAuthController);
router.post("/verify-2fa", userController.verifyTwoStepAuthController);

router.patch("/change-password", authenticate, validation(changePasswordSchema), userController.changePasswordController);
router.post("/forgot-password", validation(forgotPasswordSchema), userController.forgotPasswordController);
router.post("/reset-password", validation(resetPasswordSchema), userController.resetPasswordController);

export default router;

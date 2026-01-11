import express from "express";
import { 
  createUser, 
  loginUser, 
  getUserProfile, 
  verifyUserToken, 
  getAllUsers, 
  updateUser, 
  deleteUser,
  changePassword 
} from "../controllers/userController.js";
import { verifyToken, isAdmin, checkWhitelist } from "../middleware/auth.js";

const userRouter = express.Router();

// Public routes
userRouter.post("/", checkWhitelist, createUser);
userRouter.post("/login", loginUser);

// Protected routes (require authentication)
userRouter.get("/profile", verifyToken, getUserProfile);
userRouter.get("/verify", verifyToken, verifyUserToken);
userRouter.put("/profile", verifyToken, updateUser);
userRouter.put("/change-password", verifyToken, changePassword);

// Admin only routes
userRouter.get("/", verifyToken, isAdmin, getAllUsers);
userRouter.delete("/:email", verifyToken, isAdmin, deleteUser);

export default userRouter;
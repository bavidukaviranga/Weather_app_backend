import User from "../models/user.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
dotenv.config();

export function createUser(req, res) {

  const newUserData = req.body;
  newUserData.password = bcrypt.hashSync(newUserData.password, 10);

  const user = new User(newUserData);

  user.save().then(() => {
    res.json({
      message: "User created successfully"
    });
  }).catch(() => {
    res.json({
      message: "Error creating user"
    });
  });
}

export function loginUser(req, res) {
  User.find({ email: req.body.email }).then(
    (users) => {
      if (users.length == 0) {
        res.json({
          message: "User not found"
        });
      } else {
        const user = users[0];
        const isPasswordCorrect = bcrypt.compareSync(req.body.password, user.password);
        if (isPasswordCorrect) {
          const token = jwt.sign({ 
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            type: user.type,
            profilePicture: user.profilePicture
          }, process.env.SECRET, {
            expiresIn: "1d"
          });
          // console.log(token);

          res.json({
            message: "Login successful!",
            token: token
          });

        } else {
          res.json({
            message: "Incorrect password!"
          });
        }
      }
    }
  )
}

// Get user profile (protected route)
export function getUserProfile(req, res) {
  User.findOne({ email: req.user.email }).select("-password").then(
    (user) => {
      if (!user) {
        res.status(404).json({
          message: "User not found"
        });
      } else {
        res.json({
          user: user
        });
      }
    }
  ).catch((error) => {
    res.status(500).json({
      message: "Error fetching user profile",
      error: error.message
    });
  });
}

// Verify token endpoint
export function verifyUserToken(req, res) {
  res.json({
    message: "Token is valid",
    user: req.user
  });
}

// Get all users (admin only)
export function getAllUsers(req, res) {
  User.find().select("-password").then(
    (users) => {
      res.json({
        users: users
      });
    }
  ).catch((error) => {
    res.status(500).json({
      message: "Error fetching users",
      error: error.message
    });
  });
}

// Update user profile
export function updateUser(req, res) {
  const email = req.user.email;
  const updateData = req.body;
  
  // Don't allow password update through this endpoint
  delete updateData.password;
  delete updateData.email;
  delete updateData.type;

  User.findOneAndUpdate({ email: email }, updateData, { new: true }).select("-password").then(
    (user) => {
      if (!user) {
        res.status(404).json({
          message: "User not found"
        });
      } else {
        res.json({
          message: "User updated successfully",
          user: user
        });
      }
    }
  ).catch((error) => {
    res.status(500).json({
      message: "Error updating user",
      error: error.message
    });
  });
}

// Delete user (admin only)
export function deleteUser(req, res) {
  const email = req.params.email;
  
  User.findOneAndDelete({ email: email }).then(
    (user) => {
      if (!user) {
        res.status(404).json({
          message: "User not found"
        });
      } else {
        res.json({
          message: "User deleted successfully"
        });
      }
    }
  ).catch((error) => {
    res.status(500).json({
      message: "Error deleting user",
      error: error.message
    });
  });
}

// Change password
export function changePassword(req, res) {
  const email = req.user.email;
  const { oldPassword, newPassword } = req.body;

  if (!oldPassword || !newPassword) {
    return res.status(400).json({
      message: "Old password and new password are required"
    });
  }

  User.findOne({ email: email }).then(
    (user) => {
      if (!user) {
        res.status(404).json({
          message: "User not found"
        });
      } else {
        const isPasswordCorrect = bcrypt.compareSync(oldPassword, user.password);
        if (isPasswordCorrect) {
          user.password = bcrypt.hashSync(newPassword, 10);
          user.save().then(() => {
            res.json({
              message: "Password changed successfully"
            });
          });
        } else {
          res.status(401).json({
            message: "Incorrect old password"
          });
        }
      }
    }
  ).catch((error) => {
    res.status(500).json({
      message: "Error changing password",
      error: error.message
    });
  });
}

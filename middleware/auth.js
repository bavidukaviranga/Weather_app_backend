import jwt from "jsonwebtoken";
import dotenv from "dotenv";
dotenv.config();

// Middleware to verify JWT token
export function verifyToken(req, res, next) {
  const token = req.header("authorization")?.replace("Bearer ", "");

  if (!token) {
    return res.status(401).json({
      message: "Access denied. No token provided."
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({
      message: "Invalid token."
    });
  }
}

// Middleware to check if user is admin
export function isAdmin(req, res, next) {
  if (req.user.type !== "admin") {
    return res.status(403).json({
      message: "Access denied. Admin privileges required."
    });
  }
  next();
}

// Middleware to check if user is authenticated (optional - doesn't block)
export function optionalAuth(req, res, next) {
  const token = req.header("authorization")?.replace("Bearer ", "");
  
  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.SECRET);
      req.user = decoded;
    } catch (error) {
      console.log("Invalid token provided");
    }
  }
  next();
}

// Middleware to check whitelisted emails
export function checkWhitelist(req, res, next) {
  const whitelistedEmails = process.env.WHITELISTED_EMAILS?.split(",") || ["careers@fidenz.com"];
  
  if (!whitelistedEmails.includes(req.body.email)) {
    return res.status(403).json({
      message: "Email not whitelisted. Please contact administrator."
    });
  }
  next();
}

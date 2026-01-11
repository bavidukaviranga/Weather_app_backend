import express from 'express';
import bodyParser from 'body-parser';
import mongoose from 'mongoose';



import userRouter from './routes/userRouter.js';
import weatherRouter from './routes/weatherRouter.js';
import jwt from 'jsonwebtoken';
import cors from 'cors';
import dotenv from "dotenv";
dotenv.config()

const app = express();

const mongoUrl = process.env.MONGO_DB_URI

app.use(cors())

mongoose.connect(mongoUrl, {})

const connection = mongoose.connection;
connection.once('open', () => {
   console.log('MongoDB connection established successfully');
})

app.use(bodyParser.json());

app.use(
    (req, res, next) => {
        // console.log(req.header("authorization"));
        const token = req.header("authorization")?.replace("Bearer ", "");
        console.log(token)
        
        if (token !== null) {
            jwt.verify(token, process.env.SECRET, (error, decoded) => {
                if(!error) {
                    console.log(decoded);
                    req.user = decoded
                }
            })
        }
        next();
      
    }
)


app.use('/api/users', userRouter);
app.use('/api/weather', weatherRouter);

// Debug route
app.get('/test', (req, res) => {
    res.json({ message: 'Server is working!' });
});

app.listen(
    3000, 
    () => {
        console.log('Server is running on port 3000');
    }
);
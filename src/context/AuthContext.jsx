import React, { createContext, useContext, useState, useEffect } from 'react'
import axios from 'axios'

const AuthContext = createContext(null)

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(localStorage.getItem('token') || '')
  const [user, setUser] = useState(() => {
    try {
      const savedUser = localStorage.getItem('user')
      return savedUser ? JSON.parse(savedUser) : null
    } catch {
      return null
    }
  })
  const [loading, setLoading] = useState(true)

  // Configure axios authorization header globally
  useEffect(() => {
    if (token) {
      localStorage.setItem('token', token)
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`
    } else {
      localStorage.removeItem('token')
      delete axios.defaults.headers.common['Authorization']
    }
  }, [token])

  useEffect(() => {
    if (user) {
      localStorage.setItem('user', JSON.stringify(user))
    } else {
      localStorage.removeItem('user')
    }
  }, [user])

  // Setup interceptors for catching 401s and re-authenticating
  useEffect(() => {
    // Axios response interceptor
    const responseInterceptor = axios.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response && error.response.status === 401) {
          // Force logout on 401 Unauthorized
          setToken('')
          setUser(null)
        }
        return Promise.reject(error)
      }
    )

    // Validate the token and fetch profile on initial load
    const validateToken = async () => {
      if (token) {
        try {
          axios.defaults.headers.common['Authorization'] = `Bearer ${token}`
          const res = await axios.get('/api/auth/me')
          setUser(res.data)
        } catch (err) {
          console.error("Token verification failed, logging out...", err)
          setToken('')
          setUser(null)
        }
      }
      setLoading(false)
    }

    validateToken()

    return () => {
      axios.interceptors.response.eject(responseInterceptor)
    }
  }, [token])

  const login = async (username, password) => {
    try {
      const res = await axios.post('/api/auth/login', { username, password })
      setToken(res.data.token)
      setUser(res.data.user)
      return res.data
    } catch (error) {
      throw error.response?.data?.message || 'Login failed. Please try again.'
    }
  }

  const register = async (username, password, extraData = {}) => {
    try {
      const res = await axios.post('/api/auth/register', { username, password, ...extraData })
      setToken(res.data.token)
      setUser(res.data.user)
      return res.data
    } catch (error) {
      throw error.response?.data?.message || 'Registration failed. Please try again.'
    }
  }

  const logout = () => {
    setToken('')
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ token, user, loading, login, register, logout, setUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
